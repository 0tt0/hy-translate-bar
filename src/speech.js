// 朗读：用有道词典的公开 mp3 接口发音。宿主没有内置 TTS，只有音频播放，
// 所以这里自己拼 URL，交给 $metrix.audio 播放。同一时刻只保留一个播放器。

import { TTS_ORIGIN, TTS_PATH, TTS_MAX } from "./constants.js";
import { state, repaint } from "./state.js";
import { log } from "./host.js";

/** 上游语言码 → 发音语言。没登记的会交给有道自己判断。 */
const TTS_LANG = {
  zh: "zh",
  "zh-TR": "zh",
  yue: "zh",
  en: "en",
  ja: "ja",
  ko: "ko",
  fr: "fr",
  de: "de",
  es: "es",
  pt: "pt",
  ru: "ru",
  it: "it",
  ar: "ar",
  th: "th",
  vi: "vi",
  ms: "ms",
  id: "id",
  hi: "hi",
};

let player = null;
let resetTimer = null;

export const speechLang = (code) => TTS_LANG[String(code ?? "")] ?? "";

export function speechURL(text, langCode) {
  const word = String(text ?? "").trim().slice(0, TTS_MAX);
  if (!word) return "";
  const query = new URLSearchParams({ audio: word, type: "2" });
  const lang = speechLang(langCode);
  if (lang) query.set("le", lang);
  return `${TTS_ORIGIN}${TTS_PATH}?${query}`;
}

/** 复位「正在朗读」。 */
function finish() {
  clearTimeout(resetTimer);
  resetTimer = null;
  if (!state.speaking) return;
  state.speaking = false;
  repaint();
}

export async function stopSpeaking() {
  clearTimeout(resetTimer);
  resetTimer = null;
  const current = player;
  player = null;
  if (current) {
    try {
      await current.stop();
      await current.close();
    } catch {
      /* 已经停了 */
    }
  }
  if (state.speaking) {
    state.speaking = false;
    repaint();
  }
}

/**
 * 朗读一段文本；正在朗读时再点就是停止。
 * 不先做 caniuse("audio") 探测：实测隔离 check 环境里它返回 false，而 load/play 其实可用
 * （2026-12 实测 duration 1.776s、play ok）。发音是附加能力，真失败 catch 掉即可。
 */
export async function speak(text, langCode) {
  if (state.speaking) return stopSpeaking();

  const url = speechURL(text, langCode);
  if (!url) return;

  await stopSpeaking();
  try {
    player = await $metrix.audio.load({ url });
    const status = await player.status();
    state.speaking = true;
    repaint();
    await player.play();
    // 宿主没有「播放结束」事件，按音频时长复位（留一点余量）。
    resetTimer = setTimeout(finish, Math.max(400, (Number(status?.duration) || 2) * 1000 + 120));
  } catch (err) {
    await stopSpeaking();
    log("hy-translate speech failed:", String(err?.message ?? err));
  }
}
