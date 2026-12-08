import type { Metadata } from "next";
import { InfinitiveGerundApp } from "@/components/InfinitiveGerundApp";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "中2 不定詞＆動名詞（4形式ミックス・20問連続チャレンジ） | Inoclass",
  description:
    "中学2年の重要単元「不定詞の3用法・動名詞・to vs -ing の使い分け」を、4択穴埋め・用法見分け・2択仕分け・語順ブロックの4形式で鍛える20問連続チャレンジです。",
};

export default function InfinitiveGerundPage() {
  return <InfinitiveGerundApp />;
}
