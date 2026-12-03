import type { VocabCourseDefinition } from "@/types/vocab";
import { J1_VOCAB_COURSE } from "./j1Vocab";

export const ALL_VOCAB_COURSES: VocabCourseDefinition[] = [J1_VOCAB_COURSE];

export function getVocabCourseBySlug(slug: string): VocabCourseDefinition | undefined {
  return ALL_VOCAB_COURSES.find((c) => c.slug === slug);
}
