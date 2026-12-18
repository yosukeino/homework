import { Suspense } from "react";
import type { Metadata } from "next";
import { LiveMonitorApp } from "@/components/LiveMonitorApp";

export const metadata: Metadata = {
  title: "ライブ実況スタジアム | Inoclass",
  description:
    "みんなの連続正解タワーと逆転劇をリアルタイムで観戦できる Inoclass ライブ実況スタジアムです。",
};

export default function LiveMonitorPage() {
  return (
    <Suspense fallback={<main className="app-shell" />}>
      <LiveMonitorApp />
    </Suspense>
  );
}
