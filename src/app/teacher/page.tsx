import type { Metadata } from "next";
import { TeacherDashboardApp } from "@/components/TeacherDashboardApp";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "先生用ダッシュボード | Inoclass",
  description:
    "生徒の学習時間・取り組んだ問題数・最終学習日・単元クリア状況を確認できる先生用管理画面です。",
  robots: {
    index: false,
    follow: false,
  },
};

export default function TeacherPage() {
  return <TeacherDashboardApp />;
}
