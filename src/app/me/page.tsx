import type { Metadata } from "next";
import { StudentMyPage } from "@/components/StudentMyPage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "マイページ（学習きろく） | Inoclass",
  description:
    "総計学習時間・取り組んだ問題数・各単元のランキングと進捗をまとめて確認できる Inoclass マイページです。",
};

export default function MyPage() {
  return <StudentMyPage />;
}
