/**
 * ElevenLabs を使って不規則動詞50語の3拍子音声（例: "teach, taught, taught."）を
 * public/audio/irregular-verbs/<base>.mp3 へ一括生成するスクリプト。
 *
 * 使い方:
 *   ELEVENLABS_API_KEY=sk_... node --experimental-strip-types scripts/generate-irregular-audio.mjs
 *
 * 任意環境変数:
 *   ELEVENLABS_VOICE_ID=...   (既定: Rachel 21m00Tcm4TlvDq8ikWAM)
 *   ELEVENLABS_MODEL_ID=...   (既定: eleven_multilingual_v2)
 *   FORCE_REGEN=1             (既存ファイルを上書き再生成)
 */

import fs from "node:fs";
import path from "node:path";
import { IRREGULAR_VERBS } from "../src/data/irregularVerbs.ts";

const API_KEY = (process.env.ELEVENLABS_API_KEY || "").trim();
const VOICE_ID = (process.env.ELEVENLABS_VOICE_ID || "21m00Tcm4TlvDq8ikWAM").trim();
const MODEL_ID = (process.env.ELEVENLABS_MODEL_ID || "eleven_v3").trim();
const SPEECH_SPEED = Number(process.env.ELEVENLABS_SPEED || "0.85");
const FORCE_REGEN = process.env.FORCE_REGEN === "1";

if (!API_KEY) {
  console.error("Error: ELEVENLABS_API_KEY is required.");
  process.exit(1);
}

const outDir = path.resolve(process.cwd(), "public/audio/irregular-verbs");
fs.mkdirSync(outDir, { recursive: true });

function buildSpokenScript(verb) {
  // read は過去形・過去分詞を /red/ と発音させるため "red" を渡す
  const p2 = verb.base === "read" ? "red" : verb.past;
  const p3 = verb.base === "read" ? "red" : verb.pp;
  return `${verb.base}, ${p2}, ${p3}`;
}

async function generateOne(verb) {
  const filename = `${verb.base.trim().toLowerCase()}.mp3`;
  const outPath = path.join(outDir, filename);

  if (!FORCE_REGEN && fs.existsSync(outPath) && fs.statSync(outPath).size > 1000) {
    return { status: "skipped", filename };
  }

  const text = buildSpokenScript(verb);
  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(VOICE_ID)}?output_format=mp3_44100_128`,
    {
      method: "POST",
      headers: {
        "xi-api-key": API_KEY,
        "Content-Type": "application/json",
        Accept: "audio/mpeg",
      },
      body: JSON.stringify({
        text,
        model_id: MODEL_ID,
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.75,
          speed: SPEECH_SPEED,
        },
      }),
    }
  );

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`HTTP ${res.status} for ${verb.base}: ${errBody}`);
  }

  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(outPath, buf);
  return { status: "generated", filename, bytes: buf.length, text };
}

async function main() {
  console.log(`Generating ElevenLabs audio for ${IRREGULAR_VERBS.length} irregular verbs...`);
  let generated = 0;
  let skipped = 0;

  for (let i = 0; i < IRREGULAR_VERBS.length; i++) {
    const verb = IRREGULAR_VERBS[i];
    const result = await generateOne(verb);
    if (result.status === "generated") {
      generated += 1;
      console.log(`[${i + 1}/${IRREGULAR_VERBS.length}] OK ${result.filename} ("${result.text}", ${result.bytes} bytes)`);
      // レート制限配慮
      await new Promise((r) => setTimeout(r, 260));
    } else {
      skipped += 1;
      console.log(`[${i + 1}/${IRREGULAR_VERBS.length}] SKIP ${result.filename}`);
    }
  }

  console.log(`Done! generated=${generated}, skipped=${skipped}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
