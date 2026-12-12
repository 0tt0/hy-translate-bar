// 结果区：元信息、原文块、正文（识别中 / 翻译中 / 词条 / Markdown）、错误与空态、结果操作按钮。

import { state, busy, repaint, clearFailure } from "../state.js";
import { langLabel, SCENES } from "../langs.js";
import { clip, duration } from "../format.js";
import { resolveTarget, retry, stop } from "../translate.js";
import { copyOutput } from "../clipboard.js";
import { openURL, openScreenRecording } from "../host.js";
import { ZH, tr, fill } from "../i18n.js";
import { ICON } from "../icons.js";
import { h, iconButton, errorMessage } from "./node.js";
import { hasWordDetails, wordCard } from "./word-card.js";

/** 底部 / 输入区下方的元信息：翻译方向、分段进度、耗时。 */
export function resultMeta(fallback = "") {
  const parts = [];
  const code = state.detected?.code;
  const detected = code ? langLabel(code, ZH) || state.detected.label || code : "";
  const destination = langLabel(state.resultTarget, ZH);
  if (detected && destination) parts.push(`${detected}  →  ${destination}`);
  else if (detected) parts.push(fill("Detected {lang}", { lang: detected }));
  else if (destination) parts.push(fill("Translate to {lang}", { lang: destination }));
  if (state.status === "streaming" && state.parts.total > 1) {
    parts.push(fill("Segment {n}/{m}", { n: state.parts.index, m: state.parts.total }));
  }
  if (state.status === "stopped") parts.push(tr("Stopped"));
  const text = parts.join(" · ") || fallback;
  const elapsed = state.status === "done" && state.elapsedMs ? duration(state.elapsedMs) : "";
  return h("Text", {
    text,
    tooltip: [text, elapsed].filter(Boolean).join(" · "),
    tw: "text-[12px] font-medium text-textMuted truncate min-w-0 flex-1 tabular-nums",
    maxLines: 1,
  });
}

export const retryButton = (key, disabled) =>
  iconButton(key, ICON.retry, tr("Retry"), retry, { disabled });

export const stopButton = (key) =>
  iconButton(key, ICON.stop, tr("Stop"), stop, { color: "danger" });

export const copyButton = (key) =>
  iconButton(
    key,
    state.copied ? ICON.check : ICON.copy,
    state.copied ? tr("Copied") : tr("Copy"),
    () => {
      void copyOutput();
    },
    { disabled: !state.output, color: state.copied ? "success" : "" },
  );

function loading(label) {
  return h(
    "Column",
    { tw: "w-full items-center justify-center py-6 gap-2" },
    h("Spinner", { width: 20, height: 20 }),
    h("Text", { text: label, tw: "text-[12px] text-textMuted" }),
  );
}

function sourceInEditor(prefix) {
  return prefix === "panel" && state.draft.trim() === state.source;
}

/** 结果正文：识别中 / 翻译中 / 词条卡片 / 流式 Markdown。 */
export function resultBody(prefix) {
  if (state.status === "recognizing") return loading(tr("Recognizing…"));
  const card = state.word && wordCard(state.word, state.detected?.code, !sourceInEditor(prefix));
  // 查词信封要等字段流出来：期间不渲染原始 JSON，字段够了才换成词条卡片。
  if (state.status === "streaming" && state.scene === SCENES.word) {
    return card || loading(tr("Looking up…"));
  }
  if (state.status === "streaming" && !state.output) return loading(tr("Translating…"));
  // 词条卡片无可显示内容时（例如只有译文）降级成普通正文，不要留白。
  if (card) return card;
  if (!state.output) return null;
  return h("MarkdownStream", {
    key: `${prefix}-md-${state.renderKey}`,
    content: state.output,
    tw: "text-[17px] leading-relaxed font-serif",
    wrapCode: true,
    shareSelection: true,
    reveal:
      state.status === "streaming"
        ? { unit: "word", catchUp: 120, fade: 140 }
        : { unit: "atOnce" },
    onLink: openURL,
  });
}

/** 浮窗或草稿已变时保留可展开的原文。词条标题已经显示完整的源词。 */
export function sourceBlock(prefix) {
  const visible = sourceInEditor(prefix) || (state.status !== "error" && hasWordDetails(state.word));
  if (!state.source || (visible && !state.truncated)) {
    return null;
  }
  const expanded = state.showSource;
  return h(
    "Column",
    { tw: "w-full gap-1" },
    h(
      "ButtonBase",
      {
        key: `${prefix}-source-toggle`,
        label: expanded ? tr("Hide source") : tr("Show source"),
        tooltip: state.source.trim().slice(0, 1000),
        tw: "w-full items-start gap-2 py-1 pl-3 border-l-2 border-text/35 hover:bg-surfaceHover",
        onClick: () => {
          state.showSource = !state.showSource;
          repaint();
        },
      },
      expanded || prefix === "panel"
        ? h("Text", {
            text: expanded ? tr("Hide source") : tr("Source"),
            tw: "text-[12px] leading-[21px] font-medium text-textMuted shrink-0",
          })
        : null,
      h("Text", {
        text: expanded ? state.sourceApp || "" : clip(state.source, 180),
        tw: "text-[15px] font-serif text-textMuted flex-1 min-w-0 leading-normal",
        wrap: true,
        maxLines: prefix === "pop" ? 3 : 1,
      }),
      state.truncated ? h("Badge", { text: tr("Truncated") }) : null,
    ),
    expanded
      ? h(
          "Scroll",
          { maxHeight: 96, fillWidth: true },
          h("Text", { text: state.source, tw: "text-[15px] font-serif text-textMuted leading-normal", wrap: true }),
        )
      : null,
  );
}

/** 失败态：标题与详情都来自 state.error（errors.js 是唯一文案来源）。 */
export function errorView() {
  const error = state.error;
  if (!error) return null;

  // 失败态至少要有一个可点的出口：权限问题去设置、有原文就重试、其余直接关掉。
  let action = null;
  if (error.kind === "screen-permission" && state.support.screenRecording) {
    action = h("Button", {
      key: "open-screen-recording",
      text: tr("Open Settings"),
      onClick: openScreenRecording,
    });
  } else if (state.source) {
    action = h("Button", { key: "error-retry", text: tr("Retry"), onClick: retry });
  } else {
    action = h("Button", { key: "error-dismiss", text: tr("Dismiss"), onClick: clearFailure });
  }

  return errorMessage(error.title, error.detail, action);
}

export function emptyView(compact = false) {
  const draft = state.draft.trim();
  if (!compact && draft) {
    const lang = langLabel(resolveTarget(draft), ZH);
    return h("Text", {
      text: fill("Translate to {lang}", { lang }),
      tw: "text-[13px] text-textMuted py-2",
    });
  }
  return h(
    "Column",
    { tw: "w-full gap-2 py-2" },
    h("Text", { text: tr("Translation"), tw: "text-[12px] font-medium text-textMuted" }),
    h("Text", {
      text: tr("Select text in any app to translate it, or drop an image here."),
      tw: "text-[16px] font-serif text-textMuted leading-relaxed",
      wrap: true,
    }),
  );
}
