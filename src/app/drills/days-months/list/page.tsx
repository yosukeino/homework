import type { Metadata } from "next";
import { DaysMonthsPracticeList } from "@/components/DaysMonthsPracticeList";

export const metadata: Metadata = {
  title: "曜日・月 リズム暗記＆スペル一覧シート | Inoclass",
  description:
    "1月〜12月を3か月ずつのリズム音声で覚え、全19語のスペルと覚え方を暗記チェックできる練習シートです。",
};

export default function DaysMonthsListPage() {
  return <DaysMonthsPracticeList />;
}
