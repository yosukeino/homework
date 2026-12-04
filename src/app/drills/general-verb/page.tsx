import type { Metadata } from "next";
import { GeneralVerbOrderApp } from "@/components/GeneralVerbOrderApp";
import { isAnyStorageConfigured } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "一般動詞・三単現 語順ブロックチャレンジ | 中1英語 オンライン宿題",
  description:
    "一般動詞の平叙文・三単現・否定文・疑問文を、タップ＆ドラッグの単語ブロック並び替えで鍛える20問連続チャレンジです。",
};

export default function GeneralVerbOrderPage() {
  return <GeneralVerbOrderApp isStorageConfigured={isAnyStorageConfigured()} />;
}
