// 能力探测：只探渲染决策需要的几项；结果没变就不重绘。

import { OCR_LANGS } from "./constants.js";
import { state, repaint } from "./state.js";
import { can } from "./host.js";
import { UI_LOCALE } from "./i18n.js";

function uiOcrLang() {
  switch (UI_LOCALE) {
    case "zh-Hans":
      return "zh-Hans";
    case "zh-Hant":
      return "zh-Hant";
    case "ja":
      return "ja-JP";
    case "ko":
      return "ko-KR";
    default:
      return "en-US";
  }
}

export async function probeCapabilities() {
  const [capture, ocr, transfer, clipboard, screenRecording] = await Promise.all([
    can("desktop.captureRegion"),
    can("ocr"),
    can("render.panel.transfer"),
    can("clipboard"),
    can("settings.openSystemPermission.screen-recording"),
  ]);

  let ocrLanguages = [];
  if (ocr) {
    const first = uiOcrLang();
    const candidates = [first, ...OCR_LANGS.filter((lang) => lang !== first)];
    const flags = await Promise.all(candidates.map((lang) => can("ocr", { languages: [lang] })));
    ocrLanguages = candidates.filter((_, index) => flags[index]);
  }

  const next = { capture, ocr, ocrLanguages, transfer, clipboard, screenRecording };
  if (JSON.stringify(next) === JSON.stringify(state.support)) return;
  Object.assign(state.support, next);
  repaint();
}
