import type { V4PortraitResult } from "./portraitEngine";
import { rank } from "../../data/psychology/model";
import type { VisualProfileV4 } from "../../engine/profile/universeBindingV4";
export function atlasVisualProfile(result: V4PortraitResult): VisualProfileV4 {
  return {
    cosmicSignature: result.cosmicSignature,
    universeSeed: result.universeSeed,
    gravityProfile: result.gravityProfile,
    idealProfile: { pull: rank(result.idealSelfProfile.normalized)[0]! },
    memoryProfile: { pull: rank(result.desireScores.normalized)[0]! },
    protectionProfile: { pull: rank(result.protectionScores.normalized)[0]! },
  };
}
