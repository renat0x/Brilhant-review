import type { SearchLimits } from "./engineMessages";

export type ProfileId = "fast" | "standard" | "deep";

export interface AnalysisProfile {
  id: ProfileId;
  label: string;
  depth: number;
  movetimeMs: number;
}

export const PROFILES: readonly AnalysisProfile[] = [
  { id: "fast", label: "Fast", depth: 12, movetimeMs: 500 },
  { id: "standard", label: "Standard", depth: 14, movetimeMs: 1000 },
  { id: "deep", label: "Deep", depth: 18, movetimeMs: 2500 },
];

export const DEFAULT_PROFILE: AnalysisProfile = PROFILES[1];

/**
 * Adaptive limits: positions with very few legal moves do not need a deep search.
 * The search ends at the depth or the time limit, whichever comes first.
 */
export function limitsFor(profile: AnalysisProfile, legalMoves: number): SearchLimits {
  if (legalMoves <= 1) return { depth: 6, movetimeMs: 100 };
  if (legalMoves <= 3) {
    return {
      depth: Math.max(6, profile.depth - 4),
      movetimeMs: Math.round(profile.movetimeMs / 2),
    };
  }
  return { depth: profile.depth, movetimeMs: profile.movetimeMs };
}
