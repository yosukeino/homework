import { Suspense } from "react";
import type { Metadata } from "next";
import { RankingBoardFromQuery } from "@/components/RankingBoard";

export const metadata: Metadata = {
  title: "ランキング | Inoclass",
  description:
    "Inoclass 各単元のクリアランキング。ノーミス優先・最速タイム順でリアルタイムに更新されます。",
};

export default function RankingsPage() {
  return (
    <Suspense fallback={<main className="app-shell" />}>
      <RankingBoardFromQuery />
    </Suspense>
  );
}
