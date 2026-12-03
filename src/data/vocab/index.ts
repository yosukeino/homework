import type { VocabCourseDefinition } from "@/types/vocab";
import { J1_VOCAB_COURSE } from "./j1Vocab";
import { J2_VOCAB_COURSE } from "./j2Vocab";
import { J3_VOCAB_COURSE } from "./j3Vocab";

export const ALL_VOCAB_COURSES: VocabCourseDefinition[] = [
  J1_VOCAB_COURSE,
  J2_VOCAB_COURSE,
  J3_VOCAB_COURSE,
];

export function getVocabCourseBySlug(slug: string): VocabCourseDefinition | undefined {
  return ALL_VOCAB_COURSES.find((c) => c.slug === slug);
}
