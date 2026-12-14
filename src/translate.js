// 翻译请求编排：唯一的 run token、开始 / 重试 / 停止、目标语言与风格切换、回填历史。

import { TIMEOUT_MS } from "./constants.js";
import { SCENES, normalizeLang, pickAutoTarget } from "./langs.js";
import { UI_LOCALE } from "./i18n.js";
import { state, target, style, busy, repaint, repaintSoon, resetResult, setFailure } from "./state.js";
import { pushHistory } from "./history.js";
import { translate as request } from "./hy/index.js";
import { toFailure } from "./errors.js";
import { log } from "./host.js";

/** 当前请求：{ id, controller }。所有异步续点先比对 id，旧请求不得污染新结果。 */
let current = null;
let seq = 0;

/** 中止进行中的请求；已流出的内容保留为「已停止」。 */
export function stop() {
  if (!current) return;
  current.controller.abort();
  current = null;
  if (busy()) {
    state.status = state.output ? "stopped" : "idle";
    repaint();
  }
}

/** 中止旧请求并返回新 token（图片管线也用它占位）。 */
export function beginRun() {
  stop();
  current = { id: ++seq, controller: new AbortController() };
  return current;
}

export const isCurrent = (token) => current?.id === token.id;

export const resolveTarget = (source) =>
  target() === "auto" ? pickAutoTarget(source, UI_LOCALE) : normalizeLang(target());

/**
 * 发起一次翻译。调用方立即返回，任务在钩子之外继续；
 * keepAlive 由宿主在 selection-action 事件里提供，用于保活。
 */
export function translate({ text, scene = SCENES.auto, sourceApp = "", truncated = false, keepAlive } = {}) {
  const source = String(text ?? "").trim();
  if (!source) return;

  const token = beginRun();
  resetResult({ source, sourceApp, truncated, scene });

  const targetLang = resolveTarget(source);
  state.resultTarget = targetLang;
  const styleValue = style();
  state.status = "streaming";
  repaint();

  const timer = setTimeout(() => token.controller.abort(), TIMEOUT_MS);
  const startedAt = Date.now();

  const task = (async () => {
    try {
      const result = await request({
        text: source,
        targetLang,
        scene,
        style: styleValue,
        signal: token.controller.signal,
        onDelta: (piece) => {
          if (!isCurrent(token) || !piece) return;
          const first = !state.output;
          state.output += piece;
          if (first) repaint();
          else repaintSoon();
        },
        // 查词：上游吐的是 JSON 信封，这里只接收「已经解析得出的词条」，边到边渲染。
        onWord: (word) => {
          if (!isCurrent(token)) return;
          const first = !state.word;
          state.word = word;
          if (first) repaint();
          else repaintSoon();
        },
        onDetected: (info) => {
          if (isCurrent(token)) state.detected ??= info;
        },
        onProgress: (index, total) => {
          if (!isCurrent(token)) return;
          state.parts = { index, total };
          repaint();
        },
      });
      if (!isCurrent(token)) return;

      state.output = result.text;
      state.word = result.word;
      state.detected ??= result.detected;
      state.elapsedMs = Math.max(1, Date.now() - startedAt);
      state.status = "done";
      if (result.text) {
        pushHistory({
          source,
          output: result.text,
          target: targetLang,
          style: styleValue,
          scene,
          detected: state.detected,
          word: result.word,
        });
      }
      repaint();
    } catch (err) {
      if (!isCurrent(token)) return;
      setFailure(toFailure(err));
      log("hy-translate request failed:", state.error.detail);
    } finally {
      clearTimeout(timer);
      if (current === token) current = null;
    }
  })();

  keepAlive?.(task);
  return task;
}

/** 重试当前原文；没有原文或正在请求时返回 false。 */
export function retry() {
  if (!state.source || busy()) return false;
  translate({
    text: state.source,
    scene: state.scene,
    sourceApp: state.sourceApp,
    truncated: state.truncated,
  });
  return true;
}

export const submitDraft = () => translate({ text: state.draft });

export function setTarget(value) {
  const next = normalizeLang(value);
  if (next === target()) return;
  state.targetOverride = next;
  if (!retry()) repaint();
}

export function setStyle(value) {
  const next = String(value ?? "default");
  if (next === style()) return;
  state.styleOverride = next;
  if (!retry()) repaint();
}

/** 回填一条历史：连同它的目标语言与风格一起恢复，重试时保持一致。 */
export function restore(entry) {
  beginRun();
  resetResult({ source: entry.source, scene: entry.scene || SCENES.auto });
  state.draft = entry.source;
  state.output = entry.output;
  state.word = entry.word || null;
  state.detected = entry.detected ? { code: entry.detected, label: "" } : null;
  state.resultTarget = entry.target || "";
  if (entry.target) state.targetOverride = normalizeLang(entry.target);
  if (entry.style) state.styleOverride = entry.style;
  state.status = "done";
  repaint();
}
