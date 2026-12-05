import type { V4PortraitResult } from "./portraitEngine";
import type { PairSnapshot } from "../../engine/profile/pairing";
import { ATLAS_SCHEMA, rank } from "../../data/psychology/model";
export function atlasPairSnapshot(result: V4PortraitResult): PairSnapshot {
  return {
    schema: ATLAS_SCHEMA,
    pairingVersion: '4.0',
    questionBankVersion: "4.0",
    scoringVersion: "4.0",
    portraitVersion: "4.0",
    distribution: { ...result.gravityProfile },
    ideal: rank(result.idealSelfProfile.normalized)[0]!,
    priority: rank(result.desireScores.normalized)[0]!,
    protection: rank(result.protectionScores.normalized)[0]!,
    actual: result.actualSelfProfile.activeWeight
      ? rank(result.actualSelfProfile.normalized)[0]!
      : null,
  };
}
