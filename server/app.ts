import express, { Express, NextFunction, Request, Response } from 'express';
import {
  CreateIncidentInputSchema,
  Incident,
  ReplenishInputSchema,
  SwarmExecuteRequestSchema,
  UpdateMissionStatusSchema,
  UpdateRouteConditionSchema,
} from '../shared/types.ts';
import {
  SwarmAlreadyRunningError,
  SwarmOrchestrator,
} from './orchestrator/swarmOrchestrator.ts';
import { IOperationalRepository, createRepository } from './repository/repository.ts';
import {
  generateOperationalBriefing,
  isGeminiConfigured,
} from './services/geminiService.ts';

export interface CreateAppResult {
  app: Express;
  repository: IOperationalRepository;
  orchestrator: SwarmOrchestrator;
}

export function createApp(customRepository?: IOperationalRepository): CreateAppResult {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  const repository = customRepository ?? createRepository();
  const orchestrator = new SwarmOrchestrator(repository);

  // Security & CORS headers (never expose wildcard CORS with credentials; allow configured APP_URL / same-origin)
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

    const origin = req.headers.origin;
    const configuredUrl = process.env.APP_URL?.trim();
    const allowedOrigin =
      configuredUrl && configuredUrl !== 'MY_APP_URL'
        ? configuredUrl.replace(/\/$/, '')
        : undefined;
    const hostHeader = req.get('x-forwarded-host') || req.get('host');
    const sameOriginHttp = hostHeader ? `http://${hostHeader}` : undefined;
    const sameOriginHttps = hostHeader ? `https://${hostHeader}` : undefined;

    let isAllowedLocalhost = false;
    if (origin) {
      try {
        const parsedOrigin = new URL(origin);
        isAllowedLocalhost =
          (parsedOrigin.protocol === 'http:' || parsedOrigin.protocol === 'https:') &&
          (parsedOrigin.hostname === 'localhost' || parsedOrigin.hostname === '127.0.0.1');
      } catch {
        isAllowedLocalhost = false;
      }
    }

    if (
      origin &&
      (origin === allowedOrigin ||
        origin === sameOriginHttp ||
        origin === sameOriginHttps ||
        isAllowedLocalhost)
    ) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }

    next();
  });

  app.use(express.json({ limit: '1mb' }));

  // Health endpoint for Cloud Run readiness/liveness probes
  app.get('/api/health', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const state = await repository.getState();
      res.json({
        status: 'ok',
        service: 'resq-ai-backend',
        storageMode: repository.storageMode,
        geminiConfigured: isGeminiConfigured(),
        isExecutingSwarm: orchestrator.isRunning(),
        incidentCount: state.incidents.length,
        missionCount: state.missions.length,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  });

  // Get full operational snapshot
  app.get('/api/state', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const state = await repository.getState();
      res.json({
        ...state,
        geminiConfigured: isGeminiConfigured(),
      });
    } catch (err) {
      next(err);
    }
  });

  // Execute 5-agent swarm orchestration (JSON response)
  app.post('/api/swarm/execute', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = SwarmExecuteRequestSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({
          error: 'Invalid orchestration request parameters.',
          details: parsed.error.flatten(),
        });
        return;
      }

      const result = await orchestrator.executeSwarm({
        planningHorizonHours: parsed.data.planningHorizonHours,
        triggerSource: 'Operator Console',
      });

      res.json({
        ...result,
        geminiConfigured: isGeminiConfigured(),
      });
    } catch (err) {
      if (err instanceof SwarmAlreadyRunningError) {
        res.status(409).json({ error: err.message });
        return;
      }
      next(err);
    }
  });

  // Stream real-time 5-agent swarm execution steps over SSE
  app.post('/api/swarm/stream', async (req: Request, res: Response) => {
    const parsed = SwarmExecuteRequestSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid orchestration request parameters.',
        details: parsed.error.flatten(),
      });
      return;
    }

    if (orchestrator.isRunning()) {
      res.status(409).json({
        error: 'Swarm orchestration is already in progress. Duplicate dispatch prevented.',
      });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (payload: unknown) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    try {
      const result = await orchestrator.executeSwarm({
        planningHorizonHours: parsed.data.planningHorizonHours,
        triggerSource: 'Operator Console',
        onStepEvent: (evt) => {
          sendEvent(evt);
        },
      });

      sendEvent({
        type: 'swarm_completed',
        run: result.run,
        state: result.state,
        geminiConfigured: isGeminiConfigured(),
      });
      res.end();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Swarm stream execution failed.';
      sendEvent({ type: 'swarm_error', error: message });
      res.end();
    }
  });

  // Add simulated village incident
  app.post('/api/incidents', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = CreateIncidentInputSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Invalid incident payload.',
          details: parsed.error.flatten(),
        });
        return;
      }

      const current = await repository.getState();
      const nextNum = current.incidents.length + 1;
      const newIncident: Incident = {
        id: `VIL-AP-${String(nextNum).padStart(2, '0')}`,
        villageName: parsed.data.villageName,
        district: parsed.data.district,
        mandal: parsed.data.mandal,
        coordinates: { lat: parsed.data.lat, lng: parsed.data.lng },
        incidentType: parsed.data.incidentType,
        severity: parsed.data.severity,
        populationTotal: parsed.data.populationTotal,
        affectedPopulation: Math.min(parsed.data.affectedPopulation, parsed.data.populationTotal),
        vulnerablePopulation: Math.min(
          parsed.data.vulnerablePopulation,
          Math.min(parsed.data.affectedPopulation, parsed.data.populationTotal),
        ),
        floodDepthMeters: parsed.data.floodDepthMeters,
        roadAccessState: parsed.data.roadAccessState,
        medicalUrgencyIndex: parsed.data.medicalUrgencyIndex,
        reportedAt: new Date().toISOString(),
        notes: parsed.data.notes,
        priorityScore: null,
        priorityLevel: null,
        priorityRank: null,
        priorityExplanation: null,
        status: 'Unassigned',
        isSimulated: true,
      };

      const nearestWarehouse = [...current.warehouses].sort((a, b) => {
        const da = Math.hypot(
          a.coordinates.lat - newIncident.coordinates.lat,
          a.coordinates.lng - newIncident.coordinates.lng,
        );
        const db = Math.hypot(
          b.coordinates.lat - newIncident.coordinates.lat,
          b.coordinates.lng - newIncident.coordinates.lng,
        );
        return da - db;
      })[0];

      const nextRouteNum = current.routes.length + 1;
      const distKm = Math.max(
        18,
        Math.round(
          Math.hypot(
            nearestWarehouse.coordinates.lat - newIncident.coordinates.lat,
            nearestWarehouse.coordinates.lng - newIncident.coordinates.lng,
          ) * 111 * 1.25,
        ),
      );
      const midLat = (nearestWarehouse.coordinates.lat + newIncident.coordinates.lat) / 2;
      const midLng = (nearestWarehouse.coordinates.lng + newIncident.coordinates.lng) / 2;

      const generatedRoutes = [
        {
          id: `RTE-${String(nextRouteNum).padStart(2, '0')}`,
          name: `${nearestWarehouse.city}–${newIncident.villageName} Elevated Bypass`,
          originWarehouseId: nearestWarehouse.id,
          destinationIncidentId: newIncident.id,
          corridorDescription: `${nearestWarehouse.city} → Elevated State Arterial → ${newIncident.villageName}`,
          distanceKm: distKm,
          estimatedMinutes: Math.max(25, Math.round(distKm * 1.45)),
          condition: 'Safe' as const,
          surfaceWaterMeters: 0.2,
          riskScore: 24,
          conditionReason:
            'Simulated Bypass Open: Elevated arterial approach passable for relief convoys.',
          waypoints: [
            nearestWarehouse.coordinates,
            { lat: Number((midLat + 0.05).toFixed(4)), lng: Number((midLng + 0.04).toFixed(4)) },
            newIncident.coordinates,
          ],
          isSimulated: true as const,
        },
        {
          id: `RTE-${String(nextRouteNum + 1).padStart(2, '0')}`,
          name: `${nearestWarehouse.city}–${newIncident.villageName} Canal Feeder`,
          originWarehouseId: nearestWarehouse.id,
          destinationIncidentId: newIncident.id,
          corridorDescription: `${nearestWarehouse.city} → Lowland Canal Link → ${newIncident.villageName}`,
          distanceKm: Math.max(12, Math.round(distKm * 0.78)),
          estimatedMinutes: Math.max(20, Math.round(distKm * 1.15)),
          condition: 'Restricted' as const,
          surfaceWaterMeters: 0.95,
          riskScore: 78,
          conditionReason:
            'Simulated Restriction: Canal-side drainage overflow above safe heavy-truck threshold.',
          waypoints: [
            nearestWarehouse.coordinates,
            { lat: Number((midLat - 0.03).toFixed(4)), lng: Number((midLng - 0.03).toFixed(4)) },
            newIncident.coordinates,
          ],
          isSimulated: true as const,
        },
      ];

      const created = await repository.addIncident(newIncident, generatedRoutes);
      const state = await repository.getState();
      res.status(201).json({ incident: created, state });
    } catch (err) {
      next(err);
    }
  });

  // Replenish warehouse stock
  app.post(
    '/api/warehouses/:id/replenish',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const warehouseId = String(req.params.id ?? '').trim();
        const parsed = ReplenishInputSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: 'Invalid replenishment quantities.',
            details: parsed.error.flatten(),
          });
          return;
        }

        const totalAdded =
          parsed.data.waterLiters +
          parsed.data.foodPackets +
          parsed.data.medicalKits +
          parsed.data.emergencySupplyKits;
        if (totalAdded <= 0) {
          res.status(400).json({
            error: 'At least one resource quantity must be greater than zero.',
          });
          return;
        }

        const warehouse = await repository.replenishWarehouse(warehouseId, parsed.data);
        const state = await repository.getState();
        res.json({ warehouse, state });
      } catch (err) {
        if (err instanceof Error && err.message.includes('not found')) {
          res.status(404).json({ error: err.message });
          return;
        }
        next(err);
      }
    },
  );

  // Update simulated route condition & automatically recalculate active mission routes
  app.patch('/api/routes/:id/status', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const routeId = String(req.params.id ?? '').trim();
      const parsed = UpdateRouteConditionSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Invalid route condition payload.',
          details: parsed.error.flatten(),
        });
        return;
      }

      const route = await repository.updateRouteCondition(
        routeId,
        parsed.data.condition,
        parsed.data.conditionReason,
      );
      const recalculatedMissions = await orchestrator.recalculateRoutesOnConditionChange();
      const state = await repository.getState();
      res.json({ route, recalculatedMissions, state });
    } catch (err) {
      if (err instanceof Error && err.message.includes('not found')) {
        res.status(404).json({ error: err.message });
        return;
      }
      next(err);
    }
  });

  // Update mission delivery status
  app.patch('/api/missions/:id/status', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const missionId = String(req.params.id ?? '').trim();
      const parsed = UpdateMissionStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Invalid mission status payload.',
          details: parsed.error.flatten(),
        });
        return;
      }

      const mission = await repository.updateMissionStatus(
        missionId,
        parsed.data.status,
        parsed.data.progressPercent,
      );
      const state = await repository.getState();
      res.json({ mission, state });
    } catch (err) {
      if (err instanceof Error && err.message.includes('not found')) {
        res.status(404).json({ error: err.message });
        return;
      }
      if (err instanceof Error && err.message.includes('Cannot transition')) {
        res.status(400).json({ error: err.message });
        return;
      }
      next(err);
    }
  });

  // Reset simulated scenario
  app.post('/api/scenario/reset', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      if (orchestrator.isRunning()) {
        res.status(409).json({ error: 'Cannot reset while swarm orchestration is running.' });
        return;
      }
      const state = await repository.resetScenario();
      res.json({
        ...state,
        geminiConfigured: isGeminiConfigured(),
      });
    } catch (err) {
      next(err);
    }
  });

  // Server-side Gemini AI operational briefing
  app.post('/api/gemini/briefing', async (_req: Request, res: Response) => {
    try {
      const state = await repository.getState();
      const briefing = await generateOperationalBriefing(state);
      res.json({ briefing });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to generate operational briefing from Gemini.';
      res.status(502).json({ error: message });
    }
  });

  // 404 handler for unknown API routes
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Global error handler for API routes (sanitizes unexpected errors; handles malformed JSON cleanly)
  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Malformed JSON request body.' });
      return;
    }
    console.error('Unhandled API error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  });

  return { app, repository, orchestrator };
}
