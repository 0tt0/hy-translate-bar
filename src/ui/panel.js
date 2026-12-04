// 主面板：头部（语言 / 风格）、输入区、结果卡片、历史。

import { state, busy, repaint } from "../state.js";
import { clearHistory } from "../history.js";
import { submitDraft, retry, restore } from "../translate.js";
import { copyOutput } from "../clipboard.js";
import { captureScreen, onFileDrop, onPaste, onTransferDrop } from "../image.js";
import { ACTION_WIDTH, HISTORY_SHOWN, PANEL } from "../constants.js";
import { clip } from "../format.js";
import { langLabel } from "../langs.js";
import { ZH, tr, fill } from "../i18n.js";
import { ICON } from "../icons.js";
import { h, icon, iconButton, toast, SURFACE } from "./node.js";
import { langSelect, styleSelect } from "./selects.js";
import {
  metaText,
  resultBody,
  sourceBlock,
  errorView,
  emptyView,
  retryButton,
  stopButton,
  copyButton,
} from "./result.js";

function header() {
  return h(
    "Row",
    { tw: "w-full items-center justify-between px-4 pt-3 pb-2 gap-2" },
    h(
      "Row",
      { tw: "items-center gap-2 flex-1 min-w-0" },
      icon(ICON.translate, 16, "textMuted"),
      h("Text", {
        text: tr("Hy Translate"),
        tooltip: tr("Hy Translate"),
        tw: "text-[14px] font-semibold text-text truncate min-w-0",
        maxLines: 1,
      }),
    ),
    h(
      "Row",
      { tw: "items-center gap-1.5 shrink-0" },
      styleSelect("panel-style", 96),
      langSelect("panel-lang", 112),
    ),
  );
}

/** 拖入提示覆盖层：绝对定位，悬停切换时不改变输入区高度。 */
function dropOverlay() {
  return h(
    "Box",
    {
      key: "panel-drop",
      tw: "absolute inset-0 z-10 items-center justify-center rounded-lg border-[1.5px] border-dashed border-accent bg-surfaceHover/90",
    },
    h("Text", { text: tr("Drop to OCR and translate"), tw: "text-[12px] text-accent" }),
  );
}

function inputArea() {
  const meta = metaText();
  const submitHint = $metrix.platform === "darwin" ? "⌘↵" : "Ctrl+↵";
  return h(
    "Column",
    { tw: "w-full px-4 pt-1 pb-2 gap-2 relative" },
    state.dropHover ? dropOverlay() : null,
    h("TextArea", {
      key: "panel-input",
      value: state.draft,
      placeholder: tr("Type or paste text to translate…"),
      lines: [3, 5],
      fillWidth: true,
      onChange: (value) => {
        state.draft = value;
        repaint();
      },
      onPaste: () => {
        void onPaste();
      },
      shortcuts: { "CmdOrCtrl+Enter": submitDraft },
    }),
    h(
      "Row",
      { tw: "w-full items-center justify-between gap-2" },
      h("Text", {
        text: meta,
        tooltip: meta,
        tw: "text-[11px] text-textMuted truncate tabular-nums min-w-0 flex-1",
        maxLines: 1,
      }),
      h(
        "Row",
        { tw: "items-center gap-1 shrink-0" },
        state.support.capture
          ? iconButton("panel-ocr", ICON.crop, tr("Screenshot OCR"), () => {
              void captureScreen();
            })
          : null,
        state.support.clipboard
          ? iconButton("panel-paste", ICON.clipboard, tr("Paste image"), () => {
              void onPaste();
            })
          : null,
        // 常驻（空输入时禁用），避免出现 / 消失时推挤元信息。
        iconButton(
          "panel-clear",
          ICON.eraser,
          tr("Clear input"),
          () => {
            state.draft = "";
            repaint();
          },
          { disabled: !state.draft },
        ),
        // 固定宽度槽：提交按钮与停止按钮等宽，切换时不推挤左侧。
        busy()
          ? h(
              "Row",
              { key: "panel-action", width: ACTION_WIDTH, shrink: 0, tw: "items-center justify-end" },
              stopButton("panel-stop"),
            )
          : h("PrimaryButton", {
              key: "panel-action",
              width: ACTION_WIDTH,
              shrink: 0,
              text: `${tr("Translate")} ${submitHint}`,
              disabled: !state.draft.trim(),
              onClick: submitDraft,
            }),
      ),
    ),
    state.shortcutError
      ? h("Text", { text: state.shortcutError, tw: "text-[11px] text-warning", wrap: true })
      : null,
  );
}

function resultCard() {
  return h(
    "Column",
    { tw: "w-full rounded-[10px] bg-surfaceHover border border-border p-3 gap-2" },
    sourceBlock("panel", [retryButton("panel-retry", busy()), copyButton("panel-copy")]),
    h("Divider"),
    resultBody("panel"),
  );
}

function historyRow(entry, index) {
  const title = clip(entry.source, 48) || tr("Hy Translate");
  return h(
    "ButtonBase",
    {
      key: `hist-${index}-${entry.at || 0}`,
      label: title,
      fillWidth: true,
      padding: [8, 10],
      radius: 8,
      cursor: "pointer",
      hover: { background: "surfaceHover" },
      pressed: { background: "surfacePressed" },
      onClick: () => {
        restore(entry);
      },
    },
    h(
      "Column",
      { tw: "w-full gap-0.5" },
      h(
        "Row",
        { tw: "w-full items-center justify-between gap-2 min-w-0" },
        h("Text", {
          text: title,
          tw: "text-[13px] font-medium text-text truncate flex-1 min-w-0",
          maxLines: 1,
        }),
        h("Text", {
          text: langLabel(entry.target, ZH),
          tw: "text-[11px] text-textMuted shrink-0",
        }),
      ),
      h("Text", {
        text: clip(entry.output, 80),
        tw: "text-[12px] text-textMuted truncate",
        maxLines: 1,
      }),
    ),
  );
}

function historySection() {
  if (!state.history.length) return null;
  return h(
    "Column",
    { tw: "w-full gap-1.5" },
    h(
      "Row",
      { tw: "w-full items-center justify-between gap-2" },
      h("Text", { text: tr("Recent"), tw: "text-[12px] font-semibold text-textMuted" }),
      iconButton("panel-clear-history", ICON.trash, tr("Clear history"), () => {
        state.confirmClear = true;
        repaint();
      }),
    ),
    h(
      "Column",
      { tw: "w-full gap-0.5" },
      state.history.slice(0, HISTORY_SHOWN).map((entry, index) => historyRow(entry, index)),
    ),
  );
}

/** 拖放目标：优先富传输（能直接拿到 image/png 字节），否则退回文件拖放。 */
function dropTargetProps() {
  const onDragOver = (event) => {
    const next = !!event?.over;
    if (state.dropHover === next) return;
    state.dropHover = next;
    repaint();
  };
  return state.support.transfer
    ? {
        transferFormats: ["image/png", "application/x-mygo-file-list", "text/uri-list"],
        onTransferDrop,
        onDragOver,
      }
    : { dropFiles: true, onDrop: onFileDrop, onDragOver };
}

export function renderPanel() {
  // 确认框打开时暂停面板快捷键，避免 Esc / Enter 误触。
  const shortcuts = state.confirmClear
    ? {}
    : {
        "CmdOrCtrl+R": retry,
        // 草稿非空时把 ⌘C 留给输入框选区。
        ...(state.output && !state.draft ? { "CmdOrCtrl+C": () => void copyOutput() } : {}),
        ...(state.draft
          ? {
              Escape: () => {
                state.draft = "";
                repaint();
              },
            }
          : {}),
      };

  return h(
    "Column",
    {
      key: "hy-panel",
      preferredWidth: PANEL.width,
      preferredHeight: PANEL.height,
      fill: true,
      minHeight: 0,
      safeArea: true,
      fontSize: 13,
      textColor: "text",
      alignItems: "center",
      // material="transparent" 去掉了宿主的外层阴影与填充，这里自绘扁平表面。
      tw: SURFACE,
      shortcuts,
      ...dropTargetProps(),
    },
    // 居中限宽：Window 模式下不让行拉满整屏。
    h(
      "Column",
      { fillWidth: true, maxWidth: PANEL.maxWidth, grow: 1, minHeight: 0 },
      header(),
      inputArea(),
      h(
        "Scroll",
        { key: "panel-scroll", grow: 1, minHeight: 0, fillWidth: true, padding: [8, 16, 12, 16] },
        h(
          "Column",
          { tw: "w-full gap-4" },
          state.status === "error"
            ? errorView(false)
            : state.status !== "idle" || state.output
              ? resultCard()
              : emptyView(false),
          historySection(),
        ),
      ),
    ),
    h("AlertDialog", {
      key: "confirm-clear-history",
      open: state.confirmClear,
      title:
        state.history.length === 1
          ? tr("Clear 1 history item?")
          : fill("Clear {n} history items?", { n: state.history.length }),
      message: tr("Recent translations will be removed. This can’t be undone."),
      buttons: [tr("Clear"), tr("Cancel")],
      onAction: (index) => {
        state.confirmClear = false;
        if (index === 0) clearHistory();
        repaint();
      },
      onDismiss: () => {
        state.confirmClear = false;
        repaint();
      },
    }),
    toast(),
  );
}
