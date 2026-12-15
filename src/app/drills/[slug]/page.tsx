import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DrillChallengeApp } from "@/components/DrillChallengeApp";
import { ALL_DRILLS, getDrillBySlug } from "@/data/drills";
import { isAnyStorageConfigured } from "@/lib/supabase";

export function generateStaticParams() {
  return ALL_DRILLS.map((drill) => ({ slug: drill.slug }));
}

interface DrillPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: DrillPageProps): Promise<Metadata> {
  const { slug } = await params;
  const drill = getDrillBySlug(slug);
  if (!drill) {
    return { title: "単元が見つかりません" };
  }
  return {
    title: `${drill.title} | Inoclass`,
    description: drill.lead,
  };
}

export default async function DrillPage({ params }: DrillPageProps) {
  const { slug } = await params;
  const drill = getDrillBySlug(slug);

  if (!drill) {
    notFound();
  }

  return (
    <DrillChallengeApp
      drill={drill}
      isGasConfigured={isAnyStorageConfigured()}
    />
  );
}
