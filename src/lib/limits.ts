import type { SearchLimits } from "./engineMessages";

export type ProfileId = "fast" | "standard" | "deep";

export interface AnalysisProfile extends SearchLimits {
  id: ProfileId;
  label: string;
  /** Short note shown under the speed menu. */
  note: string;
}

/**
 * The search for each position stops at a depth or at a number of nodes, never at a time.
 * That makes the analysis repeatable: the same game gives the same result on any computer,
 * however fast it is. A faster computer only finishes sooner.
 * (Measured with Stockfish 19 on 151 positions: Standard is within about 1 point of winning
 * chances of the Deep result on average; Fast is within about 2 points.)
 */
export const PROFILES: readonly AnalysisProfile[] = [
  { id: "fast", label: "Fast", depth: 12, nodes: 150_000, note: "Quick look, about 0.1 s a move." },
  {
    id: "standard",
    label: "Standard",
    depth: 16,
    nodes: 800_000,
    note: "Balanced, about 1 s a move.",
  },
  {
    id: "deep",
    label: "Deep",
    depth: 20,
    nodes: 2_500_000,
    note: "Most precise, about 3 s a move.",
  },
];

export const DEFAULT_PROFILE: AnalysisProfile = PROFILES[1];

/** The limits sent to the engine for every position of a game. */
export function limitsFor(profile: AnalysisProfile): SearchLimits {
  return { depth: profile.depth, nodes: profile.nodes };
}
