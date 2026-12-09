// 结果区：元信息、原文块、正文（识别中 / 翻译中 / 词条 / Markdown）、错误与空态、结果操作按钮。

import { state, busy, repaint, clearFailure } from "../state.js";
import { langLabel, SCENES } from "../langs.js";
import { clip, duration } from "../format.js";
import { retry, stop } from "../translate.js";
import { copyOutput } from "../clipboard.js";
import { openURL, openScreenRecording } from "../host.js";
import { ZH, tr, fill } from "../i18n.js";
import { ICON } from "../icons.js";
import { h, iconButton, placeholder } from "./node.js";
import { wordCard } from "./word-card.js";

/** 底部 / 输入区下方的元信息：检测语言、字符数、分段进度、耗时。 */
export function metaText() {
  const parts = [];
  const code = state.detected?.code;
  const detected = code ? langLabel(code, ZH) || state.detected.label || code : "";
  if (detected) parts.push(fill("Detected {lang}", { lang: detected }));
  const draft = state.draft.trim();
  if (draft) parts.push(fill("{n} chars", { n: draft.length }));
  if (state.status === "streaming" && state.parts.total > 1) {
    parts.push(fill("Segment {n}/{m}", { n: state.parts.index, m: state.parts.total }));
  }
  if (state.status === "done" && state.elapsedMs) parts.push(duration(state.elapsedMs));
  if (state.status === "stopped") parts.push(tr("Stopped"));
  return parts.join(" · ");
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

/** 结果正文：识别中 / 翻译中 / 词条卡片 / 流式 Markdown。 */
export function resultBody(prefix) {
  if (state.status === "recognizing") return loading(tr("Recognizing…"));
  // 查词信封要等字段流出来：期间不渲染原始 JSON，字段够了才换成词条卡片。
  if (state.status === "streaming" && state.scene === SCENES.word) {
    return (state.word && wordCard(state.word, state.detected?.code)) || loading(tr("Looking up…"));
  }
  if (state.status === "streaming" && !state.output) return loading(tr("Translating…"));
  // 词条卡片无可显示内容时（例如只有译文）降级成普通正文，不要留白。
  if (state.word) {
    const card = wordCard(state.word, state.detected?.code);
    if (card) return card;
  }
  if (!state.output) return null;
  return h("MarkdownStream", {
    key: `${prefix}-md-${state.renderKey}`,
    content: state.output,
    wrapCode: true,
    shareSelection: true,
    reveal:
      state.status === "streaming"
        ? { unit: "word", catchUp: 120, fade: 140 }
        : { unit: "atOnce" },
    onLink: openURL,
  });
}

/**
 * 原文块：单行摘要，可展开全文；actions 是右侧的操作按钮。
 * padX：按钮与展开正文的左右内边距。浮窗没有右侧操作按钮，按钮会占满整行，
 * 用外层 px-2 + padX 8 让悬停高亮四周都有呼吸空间，文本仍停在 16px 内容线上。
 */
export function sourceBlock(prefix, actions = [], { padX = 0 } = {}) {
  // 按过滤后的可见动作判断，传 [cond ? button : null] 时不会留下空 Row。
  const actionNodes = actions.filter(Boolean);
  if (!state.source) {
    return actionNodes.length
      ? h("Row", { tw: "w-full items-center justify-end gap-1" }, actionNodes)
      : null;
  }
  const expanded = state.showSource;
  return h(
    "Column",
    { tw: "w-full gap-1" },
    h(
      "Row",
      { tw: "w-full items-center justify-between gap-2 min-w-0" },
      h(
        "ButtonBase",
        {
          key: `${prefix}-source-toggle`,
          label: expanded ? tr("Hide source") : tr("Show source"),
          tooltip: state.source.trim().slice(0, 1000) || tr("Source"),
          // 水平内边距由 padX 决定：默认 0，面板卡片（p-3）里标签与正文左对齐；
          // 浮窗用外层 px-2 + padX 8 折算回同一条 16px 内容线，并给悬停高亮留出间距。
          padding: [4, padX],
          radius: 6,
          cursor: "pointer",
          // 显式收缩：长原文时右侧图标按钮不能被挤出卡片。
          grow: 1,
          shrink: 1,
          tw: "min-w-0",
          hover: { background: "surfaceHover" },
          onClick: () => {
            // 读点击时的当前值：宿主会把连点放进同一批回调，闭包里的 expanded 可能是旧快照。
            state.showSource = !state.showSource;
            repaint();
          },
        },
        h(
          "Row",
          { tw: "items-center gap-2 min-w-0 flex-1" },
          h("Text", {
            text: expanded ? tr("Hide source") : tr("Source"),
            tw: "text-[11px] font-semibold text-textMuted shrink-0",
          }),
          h("Text", {
            text: expanded ? state.sourceApp || "" : clip(state.source, 48),
            tw: "text-[12px] text-textMuted truncate min-w-0",
            maxLines: 1,
          }),
          state.truncated ? h("Badge", { text: tr("Truncated") }) : null,
        ),
      ),
      // 没有可见操作按钮时不渲染空行：否则外层 gap 会在右侧多占 8px，高亮块左右不对称。
      actionNodes.length ? h("Row", { tw: "items-center gap-1 shrink-0" }, actionNodes) : null,
    ),
    expanded
      ? h(
          "Scroll",
          { maxHeight: 96, fillWidth: true, paddingX: padX },
          h("Text", { text: state.source, tw: "text-[12px] text-textMuted leading-snug", wrap: true }),
        )
      : null,
  );
}

/** 失败态：标题与详情都来自 state.error（errors.js 是唯一文案来源）。 */
export function errorView(compact = false) {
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

  return placeholder(ICON.warning, error.title, error.detail, {
    danger: true,
    tooltip: error.detail,
    action,
    compact,
  });
}

export const emptyView = (compact = false) =>
  placeholder(
    ICON.translate,
    tr("Nothing to translate yet"),
    tr("Type, paste, select text anywhere, or drop an image."),
    { compact },
  );
