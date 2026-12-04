/**
 * SoloConnect — Independent Module Public Entrypoint
 */

export { getSoloConnectConfig, isSoloConnectEnabled } from "./config";
export {
  SOLOCONNECT_MODULE_VERSION,
  SOLOCONNECT_DEFAULT_WORKSPACE,
  MATCHING_WEIGHTS,
  COMPATIBILITY_DISCLAIMER,
  DEMO_CONSENT_DISCLAIMER,
  SIMULATED_SAFETY_DISCLAIMER,
} from "./constants";
export {
  getSoloConnectSupabaseClient,
  resetSoloConnectClientForTests,
} from "./database/client";
export {
  createSoloConnectRepository,
  SupabaseSoloConnectRepository,
  FixtureSoloConnectRepository,
  type SoloConnectRepository,
} from "./database/repository";
export { buildSyntheticSeedDataset } from "./database/seed";
export { computeCompatibility } from "./matching/compatibility.model";
export { calculateDateOverlap } from "./matching/date-overlap";
export { calculateInterestSimilarity } from "./matching/interest-similarity";
export { calculateRouteOverlap } from "./matching/route-overlap";
export { rankDestinationMatches, rankJourneyCompanions } from "./matching/ranking";
export {
  registerSoloConnectTools,
  SOLOCONNECT_TOOL_NAMES,
} from "./mcp/registerTools";
export { createSoloConnectHandlers, createSoloConnectServices } from "./mcp/handlers";
export * from "./types";
