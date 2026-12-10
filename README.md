# RESQ.AI — Autonomous Disaster Response & Supply Chain Logistics Swarm

> *"Intelligence that coordinates action when every minute matters."*

RESQ.AI is a full-stack emergency operations platform built with React, TypeScript, Express, Zod validation, and server-side Google Gemini integration. It coordinates flood disaster intelligence, warehouse inventory allocation, fleet dispatch, safe corridor selection, and mission execution across a sequential five-agent swarm.

## Five-Agent Architecture

1. **Disaster Intelligence Agent** (`server/agents/disasterIntelligenceAgent.ts`) — Evaluates incident type, severity, affected & vulnerable population, flood depth, road isolation, and medical urgency to generate explainable `0–100` priority scores.
2. **Supply Management Agent** (`server/agents/supplyManagementAgent.ts`) — Calculates 72-hour relief demand (`waterLiters`, `foodPackets`, `medicalKits`, `emergencySupplyKits`), allocates from nearest operational warehouses strictly within stock limits (`availableStock >= 0` enforced), and computes unmet shortages.
3. **Fleet Monitoring Agent** (`server/agents/fleetMonitoringAgent.ts`) — Filters out vehicles in `Maintenance`, evaluates flood-depth clearance and payload capacity, and assigns mission-ready vehicles without double-booking.
4. **Route Intelligence Agent** (`server/agents/routeIntelligenceAgent.ts`) — Evaluates simulated corridors, rejects `Blocked` and `Restricted` roads with documented reasons, and selects the safest feasible `Safe` route (recalculating automatically when road conditions change).
5. **Mission Coordination Agent** (`server/agents/missionCoordinationAgent.ts`) — Combines upstream outputs into prioritized relief missions with cargo manifests, route assignments, conflict resolution, and operational warnings.

## Simulated Scenario Notice

The default scenario represents a **clearly labeled simulated cyclonic flood exercise in Coastal Andhra Pradesh** (Avanigadda, Repalle, and Amalapuram; depots in Vijayawada, Guntur, and Rajahmundry; five vehicles; nine corridor segments). It does not fabricate live GPS feeds, weather telemetry, or real disaster alerts.

## Environment Variables

See `.env.example` (no Firestore credentials are required to run RESQ.AI):

- `GEMINI_API_KEY` — Server-side API key for `@google/genai` (`gemini-4-hydrogen`) SITREP synthesis (`/api/gemini/briefing`). Never exposed to the browser.
- `PORT` — Server port (defaults to `3000` locally, `8080` in Cloud Run container).
- `DATA_MODE` — Defaults to `demo` (working local in-memory repository with realistic Andhra Pradesh flood data and session persistence). Set to `firestore` only if connecting an external Firestore project later.
- `FIRESTORE_PROJECT_ID` / `FIRESTORE_DATABASE_ID` / `GOOGLE_APPLICATION_CREDENTIALS` — Optional; only needed if switching `DATA_MODE=firestore` in a production GCP deployment.

## Local Development

```bash
npm install
npm run dev
```

Health check: `GET /api/health`

## Production Build & Google Cloud Run Deployment

### 1. Build locally to verify

```bash
npm run build
NODE_ENV=production PORT=8080 npm start
```

### 2. Deploy to Google Cloud Run

```bash
gcloud run deploy resq-ai \
  --source . \
  --region asia-southeast1 \
  --allow-unauthenticated \
  --set-env-vars "NODE_ENV=production,DATA_MODE=demo" \
  --set-secrets "GEMINI_API_KEY=GEMINI_API_KEY:latest"
```

### 3. Verify Health Endpoint

```bash
curl https://<YOUR-CLOUD-RUN-URL>/api/health
```
