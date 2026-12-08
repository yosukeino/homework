import type { Metadata } from "next";
import { PrepositionsDrillApp } from "@/components/PrepositionsDrillApp";
import { isAnyStorageConfigured } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "中1 前置詞ドリル（4形式ミックス・20問連続チャレンジ） | Inoclass",
  description:
    "中学1年で習う時・場所・方向・手段・定番フレーズの前置詞を、穴埋め・図解クイズ・ダブル空欄・2文共通の4形式で鍛える20問連続チャレンジです。",
};

export default function PrepositionsDrillPage() {
  return <PrepositionsDrillApp isStorageConfigured={isAnyStorageConfigured()} />;
}
