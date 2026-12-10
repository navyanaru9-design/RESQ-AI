import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import {
  mapScoreToPriorityLevel,
  runDisasterIntelligenceAgent,
} from '../server/agents/disasterIntelligenceAgent.ts';
import { runFleetMonitoringAgent } from '../server/agents/fleetMonitoringAgent.ts';
import { runMissionCoordinationAgent } from '../server/agents/missionCoordinationAgent.ts';
import {
  runRouteIntelligenceAgent,
  selectSafestRouteForIncident,
} from '../server/agents/routeIntelligenceAgent.ts';
import { runSupplyManagementAgent } from '../server/agents/supplyManagementAgent.ts';
import { createApp } from '../server/app.ts';
import {
  createInitialIncidents,
  createInitialRoutes,
  createInitialVehicles,
  createInitialWarehouses,
} from '../server/data/scenario.ts';
import {
  SwarmAlreadyRunningError,
  SwarmOrchestrator,
} from '../server/orchestrator/swarmOrchestrator.ts';
import { DemoInMemoryRepository, createRepository } from '../server/repository/repository.ts';
import { Incident } from '../shared/types.ts';

function makeIncident(overrides: Partial<Incident> = {}): Incident {
  return {
    id: 'VIL-TEST-01',
    villageName: 'Testapur',
    district: 'Krishna',
    mandal: 'Avanigadda',
    coordinates: { lat: 16.05, lng: 80.92 },
    incidentType: 'Cyclonic Flood',
    severity: 'Moderate',
    populationTotal: 5000,
    affectedPopulation: 1800,
    vulnerablePopulation: 350,
    floodDepthMeters: 0.9,
    roadAccessState: 'Detour Required',
    medicalUrgencyIndex: 5,
    reportedAt: new Date().toISOString(),
    notes: 'Simulated baseline incident for automated QA verification.',
    priorityScore: null,
    priorityLevel: null,
    priorityRank: null,
    priorityExplanation: null,
    status: 'Unassigned',
    isSimulated: true,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// 1. Repository & Zero-Credential Startup
// ---------------------------------------------------------------------------

test('Repository runs cleanly in demo-memory mode without Firestore credentials', async () => {
  const prevProj = process.env.FIRESTORE_PROJECT_ID;
  const prevDb = process.env.FIRESTORE_DATABASE_ID;
  const prevCreds = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  const prevMode = process.env.DATA_MODE;

  delete process.env.FIRESTORE_PROJECT_ID;
  delete process.env.FIRESTORE_DATABASE_ID;
  delete process.env.GOOGLE_APPLICATION_CREDENTIALS;
  process.env.DATA_MODE = 'demo';

  try {
    const repo = createRepository();
    assert.equal(repo.storageMode, 'demo-memory');
    const state = await repo.getState();
    assert.equal(state.incidents.length, 3);
    assert.equal(state.warehouses.length, 3);
    assert.equal(state.vehicles.length, 5);
    assert.ok(state.routes.some((r) => r.condition === 'Blocked'));
  } finally {
    if (prevProj !== undefined) process.env.FIRESTORE_PROJECT_ID = prevProj;
    if (prevDb !== undefined) process.env.FIRESTORE_DATABASE_ID = prevDb;
    if (prevCreds !== undefined) process.env.GOOGLE_APPLICATION_CREDENTIALS = prevCreds;
    if (prevMode !== undefined) process.env.DATA_MODE = prevMode;
  }
});

// ---------------------------------------------------------------------------
// 2. Disaster Intelligence Agent
// ---------------------------------------------------------------------------

test('Disaster Intelligence Agent handles normal, high, critical incidents and population scaling', () => {
  const lowPopModerate = makeIncident({
    id: 'VIL-M-1',
    villageName: 'Moderate Hamlet',
    severity: 'Moderate',
    affectedPopulation: 400,
    vulnerablePopulation: 40,
    floodDepthMeters: 0.4,
    roadAccessState: 'Passable',
    medicalUrgencyIndex: 2,
  });

  const mediumPopElevated = makeIncident({
    id: 'VIL-E-1',
    villageName: 'Elevated Village',
    severity: 'Elevated',
    affectedPopulation: 3200,
    vulnerablePopulation: 600,
    floodDepthMeters: 1.3,
    roadAccessState: 'Detour Required',
    medicalUrgencyIndex: 6,
  });

  const highIncident = makeIncident({
    id: 'VIL-H-1',
    villageName: 'High Village',
    severity: 'High',
    affectedPopulation: 5200,
    vulnerablePopulation: 1100,
    floodDepthMeters: 1.7,
    roadAccessState: 'Compromised',
    medicalUrgencyIndex: 7.5,
  });

  const criticalIncident = makeIncident({
    id: 'VIL-C-1',
    villageName: 'Critical Village',
    severity: 'Critical',
    populationTotal: 10000,
    affectedPopulation: 8000,
    vulnerablePopulation: 2200,
    floodDepthMeters: 2.5,
    roadAccessState: 'Cut Off',
    medicalUrgencyIndex: 9.5,
  });

  const out = runDisasterIntelligenceAgent({
    runId: 'TEST-DIA-01',
    incidents: [lowPopModerate, mediumPopElevated, highIncident, criticalIncident],
  });

  assert.equal(out.rankedIncidents.length, 4);
  assert.equal(out.rankedIncidents[0].id, 'VIL-C-1');
  assert.equal(out.rankedIncidents[0].priorityLevel, 'Critical');
  assert.equal(out.rankedIncidents[1].id, 'VIL-H-1');
  assert.equal(out.rankedIncidents[1].priorityLevel, 'High');
  assert.equal(out.rankedIncidents[2].id, 'VIL-E-1');
  assert.equal(out.rankedIncidents[2].priorityLevel, 'Medium');
  assert.equal(out.rankedIncidents[3].id, 'VIL-M-1');
  assert.equal(out.rankedIncidents[3].priorityLevel, 'Low');

  assert.equal(mapScoreToPriorityLevel(85), 'Critical');
  assert.equal(mapScoreToPriorityLevel(65), 'High');
  assert.equal(mapScoreToPriorityLevel(45), 'Medium');
  assert.equal(mapScoreToPriorityLevel(25), 'Low');

  // Higher affected population raises score given identical other metrics
  const smallPop = runDisasterIntelligenceAgent({
    runId: 'TEST-DIA-POP1',
    incidents: [makeIncident({ affectedPopulation: 500, vulnerablePopulation: 50 })],
  });
  const largePop = runDisasterIntelligenceAgent({
    runId: 'TEST-DIA-POP2',
    incidents: [makeIncident({ affectedPopulation: 6500, vulnerablePopulation: 50 })],
  });
  assert.ok(
    (largePop.rankedIncidents[0].priorityScore ?? 0) >
      (smallPop.rankedIncidents[0].priorityScore ?? 0),
  );
});

test('Disaster Intelligence Agent rejects missing or empty incident arrays', () => {
  assert.throws(() => {
    runDisasterIntelligenceAgent({
      runId: 'TEST-DIA-ERR',
      incidents: [],
    });
  }, /validation failed/);

  assert.throws(() => {
    runDisasterIntelligenceAgent({
      runId: 'TEST-DIA-ERR2',
      incidents: [{ id: 'BROKEN' } as unknown as Incident],
    });
  }, /validation failed/);
});

// ---------------------------------------------------------------------------
// 3. Supply Chain Agent
// ---------------------------------------------------------------------------

test('Supply Chain Agent covers demand when stocked, reports shortages when insufficient, depletes cleanly, and never goes negative', () => {
  const { rankedIncidents } = runDisasterIntelligenceAgent({
    runId: 'TEST-SUP-DIA',
    incidents: createInitialIncidents(),
  });

  // Case A: Insufficient initial stock across all depots -> shortages tracked, non-negative stock, Depleted status
  const lowWarehouses = createInitialWarehouses().map((w) => ({
    ...w,
    initialStock: { waterLiters: 1500, foodPackets: 600, medicalKits: 50, emergencySupplyKits: 80 },
    availableStock: { waterLiters: 1500, foodPackets: 600, medicalKits: 50, emergencySupplyKits: 80 },
  }));

  const insufficient = runSupplyManagementAgent({
    runId: 'TEST-SUP-LOW',
    rankedIncidents,
    warehouses: lowWarehouses,
    planningHorizonHours: 72,
  });

  assert.equal(insufficient.record.status, 'Completed with Warnings');
  assert.ok(insufficient.totalShortages.waterLiters > 0);
  assert.ok(insufficient.totalShortages.foodPackets > 0);
  assert.ok(insufficient.totalShortages.medicalKits > 0);
  assert.ok(insufficient.totalShortages.emergencySupplyKits > 0);

  for (const wh of insufficient.updatedWarehouses) {
    assert.ok(wh.availableStock.waterLiters >= 0);
    assert.ok(wh.availableStock.foodPackets >= 0);
    assert.ok(wh.availableStock.medicalKits >= 0);
    assert.ok(wh.availableStock.emergencySupplyKits >= 0);
    assert.equal(wh.operationalStatus, 'Depleted');
  }

  // Priority #1 village receives stock before lower-priority villages when supply is exhausted
  const p1Alloc = insufficient.allocations[0];
  const p3Alloc = insufficient.allocations[2];
  assert.ok(p1Alloc.allocated.waterLiters >= p3Alloc.allocated.waterLiters);

  // Case B: Sufficient stock -> zero shortage across all 4 categories
  const ampleWarehouses = createInitialWarehouses().map((w) => ({
    ...w,
    initialStock: {
      waterLiters: 50000,
      foodPackets: 30000,
      medicalKits: 5000,
      emergencySupplyKits: 8000,
    },
    availableStock: {
      waterLiters: 50000,
      foodPackets: 30000,
      medicalKits: 5000,
      emergencySupplyKits: 8000,
    },
  }));

  const sufficient = runSupplyManagementAgent({
    runId: 'TEST-SUP-OK',
    rankedIncidents,
    warehouses: ampleWarehouses,
    planningHorizonHours: 72,
  });

  assert.equal(sufficient.record.status, 'Completed');
  assert.equal(sufficient.totalShortages.waterLiters, 0);
  assert.equal(sufficient.totalShortages.foodPackets, 0);
  assert.equal(sufficient.totalShortages.medicalKits, 0);
  assert.equal(sufficient.totalShortages.emergencySupplyKits, 0);
});

// ---------------------------------------------------------------------------
// 4. Fleet Management Agent
// ---------------------------------------------------------------------------

test('Fleet Management Agent prevents double-booking, excludes Maintenance/In Transit, and applies capacity caps', () => {
  const { rankedIncidents } = runDisasterIntelligenceAgent({
    runId: 'TEST-FLT-DIA',
    incidents: createInitialIncidents(),
  });
  const { allocations } = runSupplyManagementAgent({
    runId: 'TEST-FLT-SUP',
    rankedIncidents,
    warehouses: createInitialWarehouses(),
    planningHorizonHours: 72,
  });

  // Mark VEH-04 as In Transit to simulate active field deployment conflict
  const fleet = createInitialVehicles();
  fleet[3].status = 'In Transit';
  fleet[3].assignedMissionId = 'MIS-PREV';

  const result = runFleetMonitoringAgent({
    runId: 'TEST-FLT-01',
    rankedIncidents,
    allocations,
    vehicles: fleet,
  });

  const assignedIds = result.assignments
    .map((a) => a.vehicleId)
    .filter((id): id is string => id !== null);
  assert.equal(new Set(assignedIds).size, assignedIds.length);
  assert.ok(!assignedIds.includes('VEH-04'));
  assert.ok(!assignedIds.includes('VEH-05')); // Maintenance
  assert.ok(result.record.warnings.some((w) => w.includes('VEH-05')));
  assert.ok(result.record.warnings.some((w) => w.includes('VEH-04')));
  // Capacity warning emitted when village allocation exceeds single-sortie cap
  assert.ok(result.record.warnings.some((w) => w.includes('single-sortie payload cap')));

  // When zero vehicles are available, agent holds gracefully with zero assignments
  const noneAvailable = createInitialVehicles().map((v) => ({
    ...v,
    status: 'Maintenance' as const,
  }));
  const noFleetResult = runFleetMonitoringAgent({
    runId: 'TEST-FLT-NONE',
    rankedIncidents,
    allocations,
    vehicles: noneAvailable,
  });
  assert.ok(noFleetResult.assignments.every((a) => a.vehicleId === null));
});

// ---------------------------------------------------------------------------
// 5. Route Intelligence Agent
// ---------------------------------------------------------------------------

test('Route Intelligence Agent avoids blocked/risky routes and detects unreachable destinations', () => {
  const incidents = createInitialIncidents();
  const routes = createInitialRoutes();

  // Avanigadda (VIL-AP-01): RTE-01 Blocked, RTE-07 Restricted, RTE-02 Safe (82km, risk 22) vs RTE-09 Safe (70km, risk 68, water 0.65m)
  const avanigadda = incidents.find((i) => i.id === 'VIL-AP-01')!;
  const dec1 = selectSafestRouteForIncident({
    incident: avanigadda,
    routes,
  });
  assert.equal(dec1.selectedRoute?.id, 'RTE-02');
  assert.ok(dec1.rejectedRoutes.some((r) => r.routeId === 'RTE-01'));
  assert.ok(dec1.rejectedRoutes.some((r) => r.routeId === 'RTE-07'));

  // Amalapuram (VIL-AP-03): RTE-05 Safe & shorter (64km, risk 16) vs RTE-08 Safe (88km, risk 21)
  const amalapuram = incidents.find((i) => i.id === 'VIL-AP-03')!;
  const dec3 = selectSafestRouteForIncident({
    incident: amalapuram,
    routes,
    preferredOriginWarehouseId: 'WH-AP-03',
  });
  assert.equal(dec3.selectedRoute?.id, 'RTE-05');

  // Block all routes to Amalapuram -> agent marks Failed with no safe alternative route
  const allBlockedRoutes = routes.map((r) =>
    r.destinationIncidentId === 'VIL-AP-03' ? { ...r, condition: 'Blocked' as const } : r,
  );
  const decBlocked = runRouteIntelligenceAgent({
    runId: 'TEST-RTE-BLOCKED',
    rankedIncidents: [amalapuram],
    assignments: [],
    routes: allBlockedRoutes,
  });
  assert.equal(decBlocked.routeDecisions[0].selectedRoute, null);
  assert.equal(decBlocked.record.status, 'Failed');
  assert.ok(decBlocked.record.errors.length > 0);

  // Unregistered village corridor returns explicit no-corridor reason
  const unknownVillage = makeIncident({ id: 'VIL-NO-ROUTES', villageName: 'Isolated Hamlet' });
  const decNone = selectSafestRouteForIncident({ incident: unknownVillage, routes });
  assert.equal(decNone.selectedRoute, null);
  assert.ok(decNone.decisionReason.includes('No simulated road corridors'));
});

// ---------------------------------------------------------------------------
// 6. Mission Coordination Agent
// ---------------------------------------------------------------------------

test('Mission Coordination Agent resolves duplicate requests, swaps low-clearance vehicles, and prevents duplicate bookings', () => {
  const { rankedIncidents, analyses } = runDisasterIntelligenceAgent({
    runId: 'TEST-MCA-DIA',
    incidents: createInitialIncidents(),
  });
  const { allocations, updatedWarehouses } = runSupplyManagementAgent({
    runId: 'TEST-MCA-SUP',
    rankedIncidents,
    warehouses: createInitialWarehouses(),
    planningHorizonHours: 72,
  });

  const vehicles = createInitialVehicles();
  // Force a shallow-clearance vehicle (VEH-04: 0.35m) onto Avanigadda while RTE-09 has 0.55m water
  const routes = createInitialRoutes().map((r) =>
    r.id === 'RTE-02' ? { ...r, condition: 'Blocked' as const } : r,
  );
  const forcedAssignments = rankedIncidents.map((inc, i) => ({
    incidentId: inc.id,
    villageName: inc.villageName,
    primaryWarehouseId: 'WH-AP-01',
    // Force duplicate VEH-04 booking across first two incidents to verify conflict resolution
    vehicleId: i <= 1 ? 'VEH-04' : 'VEH-03',
    vehicleCallsign: i <= 1 ? 'VEH-04 · Vijayawada Light Van' : 'VEH-03 · Rajahmundry Heavy Carrier',
    dispatchCargo: allocations[i].allocated,
    selectionReason: 'Synthetic conflict test assignment',
    capacityWarnings: [],
  }));

  const routeRun = runRouteIntelligenceAgent({
    runId: 'TEST-MCA-RTE',
    rankedIncidents,
    assignments: forcedAssignments,
    routes,
  });

  // Pass duplicate incident intentionally
  const coord = runMissionCoordinationAgent({
    runId: 'TEST-MCA-01',
    rankedIncidents: [rankedIncidents[0], ...rankedIncidents],
    analyses,
    allocations,
    assignments: forcedAssignments,
    routeDecisions: routeRun.routeDecisions,
    warehouses: updatedWarehouses,
    vehicles,
  });

  // Duplicate incident prevented + shallow-clearance swap + duplicate vehicle resolved
  assert.equal(coord.missions.length, 3);
  assert.ok(coord.conflictsResolved >= 2);
  // First mission swapped from VEH-04 (0.35m) to flood-capable unit (>=0.55m) for RTE-09
  assert.notEqual(coord.missions[0].vehicleId, 'VEH-04');
  // Unique vehicle IDs across all dispatched missions
  const committed = coord.missions
    .map((m) => m.vehicleId)
    .filter((id): id is string => id !== null);
  assert.equal(new Set(committed).size, committed.length);
});

// ---------------------------------------------------------------------------
// 7. Swarm Orchestrator & Dynamic Route Recalculation
// ---------------------------------------------------------------------------

test('End-to-end swarm execution handles handoffs, Gemini fallback, and dynamic road recalculation', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  try {
    const repo = new DemoInMemoryRepository('demo-memory');
    const orchestrator = new SwarmOrchestrator(repo);
    const stepEvents: string[] = [];

    const { run, state } = await orchestrator.executeSwarm({
      planningHorizonHours: 72,
      triggerSource: 'API Trigger',
      onStepEvent: (evt) => {
        stepEvents.push(`${evt.stepOrder}:${evt.status}`);
      },
    });

    assert.ok(stepEvents.includes('1:Running'));
    assert.ok(
      stepEvents.includes('5:Completed') || stepEvents.includes('5:Completed with Warnings'),
    );
    assert.equal(run.agentRecords.length, 5);
    assert.equal(run.aiMode, 'deterministic-fallback');
    assert.equal(state.missions.length, 3);
    assert.equal(state.missions.find((m) => m.incidentId === 'VIL-AP-01')?.vehicleId, 'VEH-01');
    assert.equal(state.missions.find((m) => m.incidentId === 'VIL-AP-01')?.routeId, 'RTE-02');

    // Block RTE-02 -> Avanigadda recalculates to RTE-09
    await repo.updateRouteCondition('RTE-02', 'Blocked', 'Landslide near Movva.');
    const r1 = await orchestrator.recalculateRoutesOnConditionChange();
    assert.equal(r1, 1);

    let next = await repo.getState();
    assert.equal(next.missions.find((m) => m.incidentId === 'VIL-AP-01')?.routeId, 'RTE-09');

    // Block RTE-09 too -> Avanigadda becomes Hold - Unreachable, other 2 remain Dispatched
    await repo.updateRouteCondition('RTE-09', 'Blocked', 'Culvert washout near Kuchipudi.');
    const r2 = await orchestrator.recalculateRoutesOnConditionChange();
    assert.equal(r2, 1);

    next = await repo.getState();
    const heldMission = next.missions.find((m) => m.incidentId === 'VIL-AP-01')!;
    assert.equal(heldMission.status, 'Hold - Unreachable');
    assert.equal(heldMission.vehicleId, null);
    assert.equal(next.missions.find((m) => m.incidentId === 'VIL-AP-02')?.status, 'Dispatched');

    // Restore RTE-02 -> Mission automatically recovers from Hold - Unreachable to Dispatched
    await repo.updateRouteCondition('RTE-02', 'Safe', 'NDRF engineers cleared Pamarru bypass.');
    const r3 = await orchestrator.recalculateRoutesOnConditionChange();
    assert.equal(r3, 1);
    next = await repo.getState();
    const restored = next.missions.find((m) => m.incidentId === 'VIL-AP-01')!;
    assert.equal(restored.routeId, 'RTE-02');
    assert.equal(restored.status, 'Dispatched');
    assert.ok(restored.vehicleId !== null);
  } finally {
    if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
  }
});

test('Re-running swarm while a mission is In Transit cleanly reassigns fleet without orphaned vehicles', async () => {
  const repo = new DemoInMemoryRepository('demo-memory');
  const orchestrator = new SwarmOrchestrator(repo);

  const first = await orchestrator.executeSwarm({
    planningHorizonHours: 72,
    triggerSource: 'Operator Console',
  });
  const mis1 = first.state.missions[0];
  await repo.updateMissionStatus(mis1.id, 'In Transit', 60);

  const second = await orchestrator.executeSwarm({
    planningHorizonHours: 72,
    triggerSource: 'Operator Console',
  });
  const activeMissionIds = new Set(second.state.missions.map((m) => m.id));
  for (const veh of second.state.vehicles) {
    if (veh.status === 'Assigned' || veh.status === 'In Transit') {
      assert.ok(veh.assignedMissionId && activeMissionIds.has(veh.assignedMissionId));
    }
  }
  assert.equal(
    second.state.vehicles.find((v) => v.id === 'VEH-05')?.status,
    'Maintenance',
  );
});

test('Orchestrator prevents duplicate concurrent dispatch and resets lock on failure', async () => {
  const repo = new DemoInMemoryRepository('demo-memory');
  const orchestrator = new SwarmOrchestrator(repo);

  const first = orchestrator.executeSwarm({
    planningHorizonHours: 72,
    triggerSource: 'Operator Console',
  });
  await assert.rejects(
    orchestrator.executeSwarm({
      planningHorizonHours: 72,
      triggerSource: 'Operator Console',
    }),
    SwarmAlreadyRunningError,
  );
  await first;
  assert.equal(orchestrator.isRunning(), false);
});

// ---------------------------------------------------------------------------
// 8. HTTP & SSE API Integration Suite
// ---------------------------------------------------------------------------

test('Express HTTP & SSE endpoints validate inputs, enforce transitions, and run end-to-end', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  const { app } = createApp(new DemoInMemoryRepository('demo-memory'));
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    // 1. Health & Security Headers
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(healthRes.headers.get('x-powered-by'), null);
    const health = await healthRes.json();
    assert.equal(health.status, 'ok');
    assert.equal(health.storageMode, 'demo-memory');

    // 2. CORS Preflight for local origin & spoofed prefix rejection
    const optRes = await fetch(`${baseUrl}/api/state`, {
      method: 'OPTIONS',
      headers: { Origin: baseUrl },
    });
    assert.equal(optRes.status, 204);
    assert.equal(optRes.headers.get('access-control-allow-origin'), baseUrl);

    const spoofedCors = await fetch(`${baseUrl}/api/state`, {
      method: 'OPTIONS',
      headers: { Origin: 'http://localhost:3000.evil.com' },
    });
    assert.equal(spoofedCors.status, 204);
    assert.equal(spoofedCors.headers.get('access-control-allow-origin'), null);

    // 3. Initial State
    const stateRes = await fetch(`${baseUrl}/api/state`);
    assert.equal(stateRes.status, 200);
    const initState = await stateRes.json();
    assert.equal(initState.incidents.length, 3);

    // 4. Malformed JSON -> 400
    const badJsonRes = await fetch(`${baseUrl}/api/incidents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"villageName": ',
    });
    assert.equal(badJsonRes.status, 400);

    // 5. Unknown API route -> 404 JSON
    const missingApi = await fetch(`${baseUrl}/api/does-not-exist`);
    assert.equal(missingApi.status, 404);
    const missingBody = await missingApi.json();
    assert.equal(missingBody.error, 'API endpoint not found.');

    // 6. Add Incident (invalid -> 400, valid -> 201)
    const badIncRes = await fetch(`${baseUrl}/api/incidents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ villageName: 'X' }),
    });
    assert.equal(badIncRes.status, 400);

    const goodIncRes = await fetch(`${baseUrl}/api/incidents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        villageName: 'Machilipatnam',
        district: 'Krishna',
        mandal: 'Machilipatnam',
        lat: 16.1875,
        lng: 81.1389,
        incidentType: 'Coastal Storm Surge',
        severity: 'High',
        populationTotal: 8000,
        affectedPopulation: 2400,
        vulnerablePopulation: 400,
        floodDepthMeters: 1.4,
        roadAccessState: 'Compromised',
        medicalUrgencyIndex: 7,
        notes: 'Simulated coastal surge test incident.',
      }),
    });
    assert.equal(goodIncRes.status, 201);
    const createdIncBody = await goodIncRes.json();
    assert.equal(createdIncBody.state.routes.length, 11);

    // 7. Replenish Warehouse (0 qty -> 400, unknown -> 404, valid -> 200)
    const zeroReplenish = await fetch(`${baseUrl}/api/warehouses/WH-AP-01/replenish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        waterLiters: 0,
        foodPackets: 0,
        medicalKits: 0,
        emergencySupplyKits: 0,
      }),
    });
    assert.equal(zeroReplenish.status, 400);

    const missingWh = await fetch(`${baseUrl}/api/warehouses/WH-UNKNOWN/replenish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ waterLiters: 500, foodPackets: 0, medicalKits: 0 }),
    });
    assert.equal(missingWh.status, 404);

    const okReplenish = await fetch(`${baseUrl}/api/warehouses/WH-AP-01/replenish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        waterLiters: 4000,
        foodPackets: 1500,
        medicalKits: 200,
        emergencySupplyKits: 300,
      }),
    });
    assert.equal(okReplenish.status, 200);

    // 8. Execute Swarm over SSE (/api/swarm/stream)
    const sseRes = await fetch(`${baseUrl}/api/swarm/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ planningHorizonHours: 72 }),
    });
    assert.equal(sseRes.status, 200);
    assert.ok(sseRes.headers.get('content-type')?.includes('text/event-stream'));
    const sseText = await sseRes.text();
    assert.ok(sseText.includes('"type":"step_update"'));
    assert.ok(sseText.includes('"type":"swarm_completed"'));

    // 9. Execute Swarm over JSON (/api/swarm/execute)
    const execRes = await fetch(`${baseUrl}/api/swarm/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ planningHorizonHours: 48 }),
    });
    assert.equal(execRes.status, 200);
    const execBody = await execRes.json();
    assert.equal(execBody.run.agentRecords.length, 5);
    assert.equal(execBody.state.missions.length, 4);
    const machilipatnamMission = execBody.state.missions.find(
      (m: { villageName: string }) => m.villageName === 'Machilipatnam',
    );
    assert.ok(machilipatnamMission);
    assert.notEqual(machilipatnamMission.routeId, 'UNROUTED');

    // 10. Mission progression & invalid transition guard (deliver VIL-AP-03, keep VIL-AP-01 Dispatched)
    const amalapuramMission = execBody.state.missions.find(
      (m: { incidentId: string; status: string }) =>
        m.incidentId === 'VIL-AP-03' && m.status === 'Dispatched',
    );
    assert.ok(amalapuramMission);
    const transitRes = await fetch(`${baseUrl}/api/missions/${amalapuramMission.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'In Transit', progressPercent: 60 }),
    });
    assert.equal(transitRes.status, 200);

    const deliverRes = await fetch(`${baseUrl}/api/missions/${amalapuramMission.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Delivered', progressPercent: 100 }),
    });
    assert.equal(deliverRes.status, 200);
    const deliveredBody = await deliverRes.json();
    assert.equal(deliveredBody.mission.status, 'Delivered');

    // Block all routes for VIL-AP-01 and verify Hold - Unreachable cannot transition to Delivered (400)
    await fetch(`${baseUrl}/api/routes/RTE-02/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ condition: 'Blocked' }),
    });
    const blockRte09 = await fetch(`${baseUrl}/api/routes/RTE-09/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ condition: 'Blocked' }),
    });
    assert.equal(blockRte09.status, 200);
    const blockBody = await blockRte09.json();
    const held = blockBody.state.missions.find(
      (m: { incidentId: string }) => m.incidentId === 'VIL-AP-01',
    );
    assert.equal(held.status, 'Hold - Unreachable');

    const badTransition = await fetch(`${baseUrl}/api/missions/${held.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Delivered', progressPercent: 100 }),
    });
    assert.equal(badTransition.status, 400);

    // 11. Gemini briefing returns explicit 502 error when GEMINI_API_KEY is absent
    const geminiRes = await fetch(`${baseUrl}/api/gemini/briefing`, { method: 'POST' });
    assert.equal(geminiRes.status, 502);

    // 12. Scenario reset restores baseline 3 incidents & 0 missions
    const resetRes = await fetch(`${baseUrl}/api/scenario/reset`, { method: 'POST' });
    assert.equal(resetRes.status, 200);
    const resetState = await resetRes.json();
    assert.equal(resetState.incidents.length, 3);
    assert.equal(resetState.missions.length, 0);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
    if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
  }
});
