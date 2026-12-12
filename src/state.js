// 状态与重绘：显式字段 + 少量选择器。不发起业务请求（编排在 translate.js / image.js）。

import { FLUSH_MS, COPY_FLASH_MS } from "./constants.js";
import { SCENES, isStyle, normalizeLang } from "./langs.js";

export const state = {
  /** 设置页里的默认值（<inputs>）。 */
  inputs: { targetLang: "auto", style: "default", shortcut: "" },
  /** 面板 / 浮窗里的会话级覆盖；null 表示沿用设置值。 */
  targetOverride: null,
  styleOverride: null,

  draft: "",
  source: "",
  sourceApp: "",
  truncated: false,
  scene: SCENES.auto,

  /** idle | recognizing | streaming | done | stopped | error */
  status: "idle",
  output: "",
  word: null,
  detected: null,
  resultTarget: "",
  /** 多段翻译的进度（仅流式期间有值）。 */
  parts: { index: 0, total: 0 },
  elapsedMs: 0,
  error: null,
  /** 每次重置结果自增，强制 MarkdownStream 重挂载。 */
  renderKey: 0,

  pinned: false,
  showSource: false,
  copied: false,
  speaking: false,
  toast: null,
  showHistory: false,
  confirmClear: false,
  dropHover: false,
  shortcutError: "",

  history: [],
  historyLoaded: false,

  /** 渲染决策需要的能力（其余能力在调用点用 host.can 探测）。 */
  support: {
    capture: false,
    ocr: false,
    ocrLanguages: [],
    transfer: false,
    clipboard: false,
    screenRecording: false,
  },
};

export const target = () => state.targetOverride ?? state.inputs.targetLang;
export const style = () => state.styleOverride ?? state.inputs.style;
export const busy = () => state.status === "streaming" || state.status === "recognizing";

// ── 重绘 ──────────────────────────────────────────────────────

let paintTimer = null;

function invalidate() {
  try {
    $metrix.invalidate();
  } catch {
    /* 宿主未就绪 */
  }
}

/** 立即请求重绘。 */
export function repaint() {
  clearTimeout(paintTimer);
  paintTimer = null;
  invalidate();
}

/** 流式输出期间合并重绘（FLUSH_MS 内最多一次）。 */
export function repaintSoon() {
  if (paintTimer != null) return;
  paintTimer = setTimeout(() => {
    paintTimer = null;
    invalidate();
  }, FLUSH_MS);
}

// ── 输入 ──────────────────────────────────────────────────────

/** 应用设置页的普通 input（幂等，可重复调用）。 */
export function applyInputs(inputs) {
  if (!inputs) return;
  state.inputs = {
    targetLang: normalizeLang(inputs.targetLang ?? "auto") || "auto",
    style: isStyle(inputs.style) ? inputs.style : "default",
    shortcut: String(inputs.shortcut ?? "").trim(),
  };
}

// ── 结果 ──────────────────────────────────────────────────────

export function resetResult({ source = "", sourceApp = "", truncated = false, scene = SCENES.auto } = {}) {
  state.source = source;
  state.sourceApp = sourceApp;
  state.truncated = truncated;
  state.scene = scene;
  state.status = "idle";
  state.output = "";
  state.word = null;
  state.detected = null;
  state.resultTarget = "";
  state.parts = { index: 0, total: 0 };
  state.elapsedMs = 0;
  state.error = null;
  state.confirmClear = false;
  state.showHistory = false;
  state.showSource = false;
  state.copied = false;
  state.renderKey += 1;
}

/** 进入失败态。 */
export function setFailure(value) {
  state.status = "error";
  state.error = value;
  repaint();
}

/** 清掉失败态：已流出的译文保留为「已停止」，否则回到空闲。没有失败态时是空操作。 */
export function clearFailure() {
  if (!state.error) return;
  state.error = null;
  state.status = state.output ? "stopped" : "idle";
  repaint();
}

// ── 瞬时 UI ───────────────────────────────────────────────────

let toastSeq = 0;

export function toast(title, type = "info") {
  state.toast = { seq: ++toastSeq, title, type };
  repaint();
}

let copyTimer = null;

export function flashCopied() {
  state.copied = true;
  repaint();
  clearTimeout(copyTimer);
  copyTimer = setTimeout(() => {
    state.copied = false;
    repaint();
  }, COPY_FLASH_MS);
}

/** lifecycle/stop：清掉瞬时 UI 状态与定时器（宿主只给 2 秒）。 */
export function resetUi() {
  clearTimeout(paintTimer);
  clearTimeout(copyTimer);
  paintTimer = copyTimer = null;
  state.pinned = false;
  state.showHistory = false;
  state.showSource = false;
  state.copied = false;
  state.speaking = false;
  state.toast = null;
  state.confirmClear = false;
  state.dropHover = false;
}
