import type { DrillDefinition } from "@/types/drill";
import { BE_VERB_DRILL } from "./be-verb";
import { COMPARISON_DRILL } from "./comparison";
import { J1_GRAMMAR_DRILL } from "./j1Grammar";
import { J3_PREFECTURAL_Q2_DRILL } from "./j3PrefecturalQ2";
import { PRONOUN_DRILL } from "./pronouns";

export const ALL_DRILLS: DrillDefinition[] = [
  BE_VERB_DRILL,
  J1_GRAMMAR_DRILL,
  PRONOUN_DRILL,
  COMPARISON_DRILL,
  J3_PREFECTURAL_Q2_DRILL,
];

export function getDrillBySlug(slug: string): DrillDefinition | undefined {
  return ALL_DRILLS.find((d) => d.slug === slug);
}
