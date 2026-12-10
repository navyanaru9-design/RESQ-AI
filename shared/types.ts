import { z } from 'zod';

export const CoordinatesSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export type Coordinates = z.infer<typeof CoordinatesSchema>;

export const SeverityLevelSchema = z.enum(['Critical', 'High', 'Elevated', 'Moderate']);
export type SeverityLevel = z.infer<typeof SeverityLevelSchema>;

export const PriorityLevelSchema = z.enum(['Critical', 'High', 'Medium', 'Low']);
export type PriorityLevel = z.infer<typeof PriorityLevelSchema>;

export const IncidentStatusSchema = z.enum([
  'Unassigned',
  'Analyzing',
  'Coordinated',
  'In Relief',
  'Stabilized',
]);
export type IncidentStatus = z.infer<typeof IncidentStatusSchema>;

export const IncidentSchema = z.object({
  id: z.string().min(1),
  villageName: z.string().min(1),
  district: z.string().min(1),
  mandal: z.string().min(1),
  coordinates: CoordinatesSchema,
  incidentType: z.enum(['Cyclonic Flood', 'Embankment Breach', 'Coastal Storm Surge']),
  severity: SeverityLevelSchema,
  populationTotal: z.number().int().positive(),
  affectedPopulation: z.number().int().nonnegative(),
  vulnerablePopulation: z.number().int().nonnegative(),
  floodDepthMeters: z.number().nonnegative(),
  roadAccessState: z.enum(['Cut Off', 'Compromised', 'Detour Required', 'Passable']),
  medicalUrgencyIndex: z.number().min(1).max(10),
  reportedAt: z.string(),
  notes: z.string(),
  priorityScore: z.number().min(0).max(100).nullable(),
  priorityLevel: PriorityLevelSchema.nullable(),
  priorityRank: z.number().int().positive().nullable(),
  priorityExplanation: z.string().nullable(),
  status: IncidentStatusSchema,
  isSimulated: z.literal(true),
});
export type Incident = z.infer<typeof IncidentSchema>;

export const ResourceStockSchema = z.object({
  waterLiters: z.number().int().nonnegative(),
  foodPackets: z.number().int().nonnegative(),
  medicalKits: z.number().int().nonnegative(),
  emergencySupplyKits: z.number().int().nonnegative(),
});
export type ResourceStock = z.infer<typeof ResourceStockSchema>;

export const WarehouseSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  city: z.string().min(1),
  coordinates: CoordinatesSchema,
  initialStock: ResourceStockSchema,
  availableStock: ResourceStockSchema,
  allocatedStock: ResourceStockSchema,
  operationalStatus: z.enum(['Operational', 'Low Stock', 'Depleted']),
  isSimulated: z.literal(true),
});
export type Warehouse = z.infer<typeof WarehouseSchema>;

export const VehicleStatusSchema = z.enum(['Available', 'Assigned', 'In Transit', 'Maintenance']);
export type VehicleStatus = z.infer<typeof VehicleStatusSchema>;

export const VehicleSchema = z.object({
  id: z.string().min(1),
  callsign: z.string().min(1),
  type: z.string().min(1),
  homeWarehouseId: z.string().min(1),
  currentLocationLabel: z.string().min(1),
  simulatedCoordinates: CoordinatesSchema,
  status: VehicleStatusSchema,
  operationalCondition: z.string().min(1),
  fuelPercent: z.number().min(0).max(100),
  floodCapable: z.boolean(),
  maxFloodDepthMeters: z.number().nonnegative(),
  capacity: z.object({
    waterLiters: z.number().int().nonnegative(),
    foodPackets: z.number().int().nonnegative(),
    medicalKits: z.number().int().nonnegative(),
    emergencySupplyKits: z.number().int().nonnegative(),
    maxPayloadKg: z.number().int().positive(),
  }),
  assignedMissionId: z.string().nullable(),
  isSimulated: z.literal(true),
});
export type Vehicle = z.infer<typeof VehicleSchema>;

export const RouteConditionSchema = z.enum(['Safe', 'Blocked', 'Restricted']);
export type RouteCondition = z.infer<typeof RouteConditionSchema>;

export const RouteSegmentSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  originWarehouseId: z.string().min(1),
  destinationIncidentId: z.string().min(1),
  corridorDescription: z.string().min(1),
  distanceKm: z.number().positive(),
  estimatedMinutes: z.number().int().positive(),
  condition: RouteConditionSchema,
  surfaceWaterMeters: z.number().nonnegative(),
  riskScore: z.number().min(0).max(100),
  conditionReason: z.string().min(1),
  waypoints: z.array(CoordinatesSchema).min(2),
  isSimulated: z.literal(true),
});
export type RouteSegment = z.infer<typeof RouteSegmentSchema>;

export const VillageAllocationSchema = z.object({
  incidentId: z.string(),
  villageName: z.string(),
  demand: ResourceStockSchema,
  allocated: ResourceStockSchema,
  shortage: ResourceStockSchema,
  warehouseSources: z.array(
    z.object({
      warehouseId: z.string(),
      warehouseName: z.string(),
      waterLiters: z.number().int().nonnegative(),
      foodPackets: z.number().int().nonnegative(),
      medicalKits: z.number().int().nonnegative(),
      emergencySupplyKits: z.number().int().nonnegative(),
    }),
  ),
});
export type VillageAllocation = z.infer<typeof VillageAllocationSchema>;

export const MissionStatusSchema = z.enum([
  'Planned',
  'Dispatched',
  'In Transit',
  'Delivered',
  'Hold - Shortage',
  'Hold - Unreachable',
]);
export type MissionStatus = z.infer<typeof MissionStatusSchema>;

export const ReliefMissionSchema = z.object({
  id: z.string().min(1),
  missionCode: z.string().min(1),
  priorityRank: z.number().int().positive(),
  priorityLevel: PriorityLevelSchema,
  priorityScore: z.number().min(0).max(100),
  incidentId: z.string().min(1),
  villageName: z.string().min(1),
  warehouseId: z.string().min(1),
  warehouseName: z.string().min(1),
  vehicleId: z.string().nullable(),
  vehicleCallsign: z.string().nullable(),
  routeId: z.string().min(1),
  routeName: z.string().min(1),
  distanceKm: z.number().positive(),
  estimatedMinutes: z.number().int().positive(),
  cargo: ResourceStockSchema,
  unmetShortage: ResourceStockSchema,
  status: MissionStatusSchema,
  progressPercent: z.number().min(0).max(100),
  rationale: z.string(),
  vehicleSelectionReason: z.string(),
  routeSelectionReason: z.string(),
  warnings: z.array(z.string()),
  createdAt: z.string(),
  isSimulated: z.literal(true),
});
export type ReliefMission = z.infer<typeof ReliefMissionSchema>;

export const AgentNameSchema = z.enum([
  'Disaster Intelligence Agent',
  'Supply Chain Agent',
  'Fleet Management Agent',
  'Route Intelligence Agent',
  'Mission Coordination Agent',
]);
export type AgentName = z.infer<typeof AgentNameSchema>;

export const AgentExecutionStatusSchema = z.enum([
  'Pending',
  'Running',
  'Completed',
  'Completed with Warnings',
  'Failed',
]);
export type AgentExecutionStatus = z.infer<typeof AgentExecutionStatusSchema>;

export const AgentExecutionRecordSchema = z.object({
  id: z.string(),
  runId: z.string(),
  stepOrder: z.number().int().min(1).max(5),
  agentName: AgentNameSchema,
  taskPerformed: z.string(),
  status: AgentExecutionStatusSchema,
  timestamp: z.string(),
  durationMs: z.number().nonnegative(),
  inputSummary: z.record(z.string(), z.unknown()),
  decision: z.string(),
  explanation: z.string(),
  outputSummary: z.record(z.string(), z.unknown()),
  warnings: z.array(z.string()),
  errors: z.array(z.string()),
});
export type AgentExecutionRecord = z.infer<typeof AgentExecutionRecordSchema>;

export const SwarmRunSchema = z.object({
  runId: z.string(),
  startedAt: z.string(),
  completedAt: z.string(),
  status: z.enum(['Completed', 'Completed with Warnings', 'Failed']),
  triggerSource: z.enum(['Operator Console', 'API Trigger']),
  planningHorizonHours: z.number().int().positive(),
  aiContextSummary: z.string(),
  aiMode: z.enum(['gemini-4-hydrogen', 'deterministic-fallback']),
  summary: z.object({
    incidentsAnalyzed: z.number().int().nonnegative(),
    missionsGenerated: z.number().int().nonnegative(),
    vehiclesAssigned: z.number().int().nonnegative(),
    routesEvaluated: z.number().int().nonnegative(),
    routesRejected: z.number().int().nonnegative(),
    conflictsResolved: z.number().int().nonnegative(),
    totalShortages: ResourceStockSchema,
  }),
  agentRecords: z.array(AgentExecutionRecordSchema),
  warnings: z.array(z.string()),
  errors: z.array(z.string()),
});
export type SwarmRun = z.infer<typeof SwarmRunSchema>;

export interface OperationalState {
  scenarioInfo: {
    title: string;
    region: string;
    isSimulated: true;
    simulationNotice: string;
    lastUpdated: string;
    storageMode: 'demo-memory' | 'firestore' | 'demo-fallback';
  };
  incidents: Incident[];
  warehouses: Warehouse[];
  vehicles: Vehicle[];
  routes: RouteSegment[];
  missions: ReliefMission[];
  swarmRuns: SwarmRun[];
  isExecutingSwarm: boolean;
}

export const CreateIncidentInputSchema = z.object({
  villageName: z.string().trim().min(2).max(80),
  district: z.string().trim().min(2).max(60),
  mandal: z.string().trim().min(2).max(60),
  lat: z.number().min(13).max(20),
  lng: z.number().min(77).max(85),
  incidentType: z.enum(['Cyclonic Flood', 'Embankment Breach', 'Coastal Storm Surge']),
  severity: SeverityLevelSchema,
  populationTotal: z.number().int().min(100).max(500000),
  affectedPopulation: z.number().int().min(50).max(500000),
  vulnerablePopulation: z.number().int().min(0).max(200000),
  floodDepthMeters: z.number().min(0).max(10),
  roadAccessState: z.enum(['Cut Off', 'Compromised', 'Detour Required', 'Passable']),
  medicalUrgencyIndex: z.number().min(1).max(10),
  notes: z.string().trim().min(3).max(300),
});

export const ReplenishInputSchema = z.object({
  waterLiters: z.number().int().min(0).max(200000),
  foodPackets: z.number().int().min(0).max(200000),
  medicalKits: z.number().int().min(0).max(50000),
  emergencySupplyKits: z.number().int().min(0).max(50000).optional().default(0),
});

export const UpdateRouteConditionSchema = z.object({
  condition: RouteConditionSchema,
  conditionReason: z.string().trim().min(3).max(240).optional(),
});

export const UpdateMissionStatusSchema = z.object({
  status: MissionStatusSchema,
  progressPercent: z.number().min(0).max(100),
});

export const SwarmExecuteRequestSchema = z.object({
  planningHorizonHours: z.number().int().min(24).max(168).optional().default(72),
});
