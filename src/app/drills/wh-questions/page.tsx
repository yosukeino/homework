import type { Metadata } from "next";
import { WhQuestionsDrillApp } from "@/components/WhQuestionsDrillApp";

export const metadata: Metadata = {
  title: "中1 疑問詞ドリル（4択30問＋語句整序20問・20問連続） | Inoclass",
  description:
    "中学1年で習う単体疑問詞・複合疑問詞（What time / How many friends など）を、4択30問と語句整序ブロック20問の計50問で鍛える20問連続正解チャレンジです。",
};

export default function WhQuestionsDrillPage() {
  return <WhQuestionsDrillApp />;
}
