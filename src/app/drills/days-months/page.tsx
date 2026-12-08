import type { Metadata } from "next";
import { DaysMonthsDrillApp } from "@/components/DaysMonthsDrillApp";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "曜日と月のスペル特訓（10問連続チャレンジ） | Inoclass",
  description:
    "中1英語で必須の曜日7語＋月12語（全19語）のスペルを文字タイル組み立てとリズム暗記音声で定着させる10問連続チャレンジです。",
};

export default function DaysMonthsDrillPage() {
  return <DaysMonthsDrillApp />;
}
