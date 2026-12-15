import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { VocabCircuitApp } from "@/components/VocabCircuitApp";
import { ALL_VOCAB_COURSES, getVocabCourseBySlug } from "@/data/vocab";
import { isAnyStorageConfigured } from "@/lib/supabase";

export function generateStaticParams() {
  return ALL_VOCAB_COURSES.map((course) => ({ slug: course.slug }));
}

interface VocabPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: VocabPageProps): Promise<Metadata> {
  const { slug } = await params;
  const course = getVocabCourseBySlug(slug);
  if (!course) {
    return { title: "英単語コースが見つかりません" };
  }
  return {
    title: `${course.title} | Inoclass`,
    description: course.lead,
  };
}

export default async function VocabCoursePage({ params }: VocabPageProps) {
  const { slug } = await params;
  const course = getVocabCourseBySlug(slug);
  if (!course) {
    notFound();
  }

  return (
    <VocabCircuitApp
      course={course}
      isGasConfigured={isAnyStorageConfigured()}
    />
  );
}
