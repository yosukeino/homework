import type { Metadata } from "next";
import { LiveMonitorApp } from "@/components/LiveMonitorApp";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "先生用リアルタイム実況ボード | Inoclass",
  description:
    "生徒の連続正解数と間違えた問題・解説をリアルタイムで把握できる Inoclass 先生用モニター画面です。",
  robots: {
    index: false,
    follow: false,
  },
};

export default function LiveMonitorPage() {
  return <LiveMonitorApp />;
}
