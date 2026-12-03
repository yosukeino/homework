import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { VocabCircuitApp } from "@/components/VocabCircuitApp";
import { getVocabCourseBySlug } from "@/data/vocab";
import { isAnyStorageConfigured } from "@/lib/supabase";

export const dynamic = "force-dynamic";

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
    title: `${course.title} | ${course.grade} オンライン宿題`,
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
