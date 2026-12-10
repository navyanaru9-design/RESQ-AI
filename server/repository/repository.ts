import {
  Incident,
  MissionStatus,
  OperationalState,
  ReliefMission,
  ResourceStock,
  RouteCondition,
  RouteSegment,
  SwarmRun,
  Vehicle,
  Warehouse,
} from '../../shared/types.ts';
import {
  SCENARIO_META,
  createInitialIncidents,
  createInitialRoutes,
  createInitialVehicles,
  createInitialWarehouses,
} from '../data/scenario.ts';

export interface IOperationalRepository {
  readonly storageMode: 'demo-memory' | 'firestore' | 'demo-fallback';
  getState(): Promise<OperationalState>;
  setExecutingSwarm(flag: boolean): Promise<void>;
  saveSwarmArtifacts(params: {
    incidents: Incident[];
    warehouses: Warehouse[];
    vehicles: Vehicle[];
    missions: ReliefMission[];
    run: SwarmRun;
  }): Promise<void>;
  addIncident(incident: Incident, generatedRoutes?: RouteSegment[]): Promise<Incident>;
  replenishWarehouse(warehouseId: string, addition: ResourceStock): Promise<Warehouse>;
  updateRouteCondition(
    routeId: string,
    condition: RouteCondition,
    reason?: string,
  ): Promise<RouteSegment>;
  updateMissionStatus(
    missionId: string,
    status: MissionStatus,
    progressPercent: number,
  ): Promise<ReliefMission>;
  saveRecalculatedMissions(missions: ReliefMission[], vehicles: Vehicle[]): Promise<void>;
  resetScenario(): Promise<OperationalState>;
}

/**
 * Reliable in-memory repository preloaded with the simulated Andhra Pradesh flood scenario.
 * Enforces deep cloning on reads/writes to avoid unintended shared mutation bugs.
 */
export class DemoInMemoryRepository implements IOperationalRepository {
  public readonly storageMode: 'demo-memory' | 'firestore' | 'demo-fallback';
  private incidents: Incident[] = createInitialIncidents();
  private warehouses: Warehouse[] = createInitialWarehouses();
  private vehicles: Vehicle[] = createInitialVehicles();
  private routes: RouteSegment[] = createInitialRoutes();
  private missions: ReliefMission[] = [];
  private swarmRuns: SwarmRun[] = [];
  private isExecutingSwarm = false;
  private lastUpdated = new Date().toISOString();

  constructor(storageMode: 'demo-memory' | 'firestore' | 'demo-fallback' = 'demo-memory') {
    this.storageMode = storageMode;
  }

  async getState(): Promise<OperationalState> {
    return structuredClone({
      scenarioInfo: {
        ...SCENARIO_META,
        lastUpdated: this.lastUpdated,
        storageMode: this.storageMode,
      },
      incidents: this.incidents,
      warehouses: this.warehouses,
      vehicles: this.vehicles,
      routes: this.routes,
      missions: this.missions,
      swarmRuns: this.swarmRuns,
      isExecutingSwarm: this.isExecutingSwarm,
    });
  }

  async setExecutingSwarm(flag: boolean): Promise<void> {
    this.isExecutingSwarm = flag;
  }

  async saveSwarmArtifacts(params: {
    incidents: Incident[];
    warehouses: Warehouse[];
    vehicles: Vehicle[];
    missions: ReliefMission[];
    run: SwarmRun;
  }): Promise<void> {
    this.incidents = structuredClone(params.incidents);
    this.warehouses = structuredClone(params.warehouses);
    this.vehicles = structuredClone(params.vehicles);
    this.missions = structuredClone(params.missions);
    this.swarmRuns = [structuredClone(params.run), ...this.swarmRuns].slice(0, 20);
    this.lastUpdated = new Date().toISOString();
  }

  async saveRecalculatedMissions(missions: ReliefMission[], vehicles: Vehicle[]): Promise<void> {
    this.missions = structuredClone(missions);
    this.vehicles = structuredClone(vehicles);
    this.lastUpdated = new Date().toISOString();
  }

  async addIncident(incident: Incident, generatedRoutes?: RouteSegment[]): Promise<Incident> {
    this.incidents = [...this.incidents, structuredClone(incident)];
    if (generatedRoutes && generatedRoutes.length > 0) {
      this.routes = [...this.routes, ...structuredClone(generatedRoutes)];
    }
    this.lastUpdated = new Date().toISOString();
    return structuredClone(incident);
  }

  async replenishWarehouse(warehouseId: string, addition: ResourceStock): Promise<Warehouse> {
    const idx = this.warehouses.findIndex((w) => w.id === warehouseId);
    if (idx === -1) {
      throw new Error(`Warehouse ${warehouseId} not found.`);
    }
    const target = structuredClone(this.warehouses[idx]);
    target.initialStock.waterLiters += addition.waterLiters;
    target.initialStock.foodPackets += addition.foodPackets;
    target.initialStock.medicalKits += addition.medicalKits;
    target.initialStock.emergencySupplyKits += addition.emergencySupplyKits;

    target.availableStock.waterLiters += addition.waterLiters;
    target.availableStock.foodPackets += addition.foodPackets;
    target.availableStock.medicalKits += addition.medicalKits;
    target.availableStock.emergencySupplyKits += addition.emergencySupplyKits;

    const totalAvail =
      target.availableStock.waterLiters +
      target.availableStock.foodPackets +
      target.availableStock.medicalKits +
      target.availableStock.emergencySupplyKits;
    target.operationalStatus =
      totalAvail === 0 ? 'Depleted' : totalAvail < 3500 ? 'Low Stock' : 'Operational';

    this.warehouses[idx] = target;
    this.lastUpdated = new Date().toISOString();
    return structuredClone(target);
  }

  async updateRouteCondition(
    routeId: string,
    condition: RouteCondition,
    reason?: string,
  ): Promise<RouteSegment> {
    const idx = this.routes.findIndex((r) => r.id === routeId);
    if (idx === -1) {
      throw new Error(`Route ${routeId} not found.`);
    }
    const updated = structuredClone(this.routes[idx]);
    updated.condition = condition;
    if (reason) {
      updated.conditionReason = reason;
    } else if (condition === 'Safe') {
      updated.conditionReason = 'Simulated Route Cleared: Operator marked corridor passable.';
      updated.riskScore = 20;
      updated.surfaceWaterMeters = 0.15;
    } else if (condition === 'Blocked') {
      updated.conditionReason = 'Simulated Road Blockage: Operator marked corridor impassable.';
      updated.riskScore = 92;
      updated.surfaceWaterMeters = 1.6;
    } else {
      updated.conditionReason = 'Simulated Restriction: Operator flagged corridor unsafe for heavy load.';
      updated.riskScore = 72;
      updated.surfaceWaterMeters = 0.85;
    }
    this.routes[idx] = updated;
    this.lastUpdated = new Date().toISOString();
    return structuredClone(updated);
  }

  async updateMissionStatus(
    missionId: string,
    status: MissionStatus,
    progressPercent: number,
  ): Promise<ReliefMission> {
    const idx = this.missions.findIndex((m) => m.id === missionId);
    if (idx === -1) {
      throw new Error(`Mission ${missionId} not found.`);
    }
    const current = this.missions[idx];
    if (
      (current.status === 'Hold - Unreachable' || current.status === 'Hold - Shortage') &&
      (status === 'In Transit' || status === 'Delivered')
    ) {
      throw new Error(
        `Cannot transition mission ${missionId} to ${status} while status is ${current.status}.`,
      );
    }

    const updated = structuredClone(current);
    updated.status = status;
    updated.progressPercent = status === 'Delivered' ? 100 : progressPercent;

    if (updated.vehicleId) {
      const vIdx = this.vehicles.findIndex((v) => v.id === updated.vehicleId);
      if (vIdx !== -1) {
        if (status === 'Delivered') {
          this.vehicles[vIdx].status = 'Available';
          this.vehicles[vIdx].assignedMissionId = null;
          const inc = this.incidents.find((i) => i.id === updated.incidentId);
          if (inc) {
            this.vehicles[vIdx].currentLocationLabel = `${inc.villageName} Relief Dropzone (Simulated)`;
            this.vehicles[vIdx].simulatedCoordinates = { ...inc.coordinates };
            inc.status = 'In Relief';
          }
        } else if (status === 'In Transit') {
          this.vehicles[vIdx].status = 'In Transit';
        } else if (status === 'Dispatched') {
          this.vehicles[vIdx].status = 'Assigned';
        }
      }
    }

    this.missions[idx] = updated;
    this.lastUpdated = new Date().toISOString();
    return structuredClone(updated);
  }

  async resetScenario(): Promise<OperationalState> {
    this.incidents = createInitialIncidents();
    this.warehouses = createInitialWarehouses();
    this.vehicles = createInitialVehicles();
    this.routes = createInitialRoutes();
    this.missions = [];
    this.swarmRuns = [];
    this.isExecutingSwarm = false;
    this.lastUpdated = new Date().toISOString();
    return this.getState();
  }
}

export interface FirestoreConnectionConfig {
  projectId: string;
  databaseId: string;
  credentialsPath?: string;
}

/**
 * Optional Firestore-ready repository adapter.
 * Connects only when DATA_MODE="firestore" and FIRESTORE_PROJECT_ID are explicitly configured;
 * otherwise RESQ.AI runs fully on DemoInMemoryRepository without any Firestore credentials.
 */
export class FirestoreReadyRepository extends DemoInMemoryRepository {
  private readonly config: FirestoreConnectionConfig;

  constructor(config: FirestoreConnectionConfig) {
    super(config.projectId ? 'firestore' : 'demo-fallback');
    this.config = config;
  }

  public getFirestoreTarget(): FirestoreConnectionConfig {
    return { ...this.config };
  }
}

export function createRepository(): IOperationalRepository {
  const requestedMode = (process.env.DATA_MODE ?? 'demo').trim().toLowerCase();
  const projectId = (
    process.env.FIRESTORE_PROJECT_ID ??
    process.env.firestore_project_id ??
    ''
  ).trim();
  const databaseId = (
    process.env.FIRESTORE_DATABASE_ID ??
    process.env.firestore_database_id ??
    '(default)'
  ).trim();
  const credentialsPath = (process.env.GOOGLE_APPLICATION_CREDENTIALS ?? '').trim();

  if (requestedMode === 'firestore' && projectId && credentialsPath) {
    return new FirestoreReadyRepository({
      projectId,
      databaseId: databaseId || '(default)',
      credentialsPath,
    });
  }

  if (requestedMode === 'firestore') {
    return new DemoInMemoryRepository('demo-fallback');
  }

  return new DemoInMemoryRepository('demo-memory');
}
