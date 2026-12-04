import type { Metadata } from "next";
import { IrregularVerbPracticeList } from "@/components/IrregularVerbPracticeList";

export const metadata: Metadata = {
  title: "不規則動詞 50語 練習用一覧表（音声付き） | 中2〜3英語",
  description:
    "中学英語の不規則動詞50語をAAA/ABA/ABB/ABC型別に整理。暗記シート機能と3拍子英語音声の連続聞き流しで練習できます。",
};

export default function IrregularVerbListPage() {
  return <IrregularVerbPracticeList />;
}
