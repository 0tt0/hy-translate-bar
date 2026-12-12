// 主面板：头部（语言 / 风格）、输入区、译文、历史与操作栏。

import { state, busy, repaint } from "../state.js";
import { clearHistory } from "../history.js";
import { submitDraft, retry, restore, stop } from "../translate.js";
import { copyOutput } from "../clipboard.js";
import { captureScreen, onFileDrop, onPaste, onTransferDrop } from "../image.js";
import { ACTION_WIDTH, PANEL } from "../constants.js";
import { clip } from "../format.js";
import { langLabel } from "../langs.js";
import { ZH, tr, fill } from "../i18n.js";
import { ICON } from "../icons.js";
import { h, icon, iconButton, toast, brandIcon, rule, SURFACE } from "./node.js";
import { langSelect, styleSelect } from "./selects.js";
import {
  resultMeta,
  resultBody,
  sourceBlock,
  errorView,
  emptyView,
  retryButton,
  copyButton,
} from "./result.js";

function header() {
  return h(
    "Row",
    { tw: "w-full items-center justify-between px-5 pt-4 pb-2 gap-1 flex-wrap" },
    h(
      "Row",
      { tw: "items-center gap-1 shrink-0" },
      brandIcon(),
      h("Text", {
        text: tr("Hy Translate"),
        tooltip: tr("Hy Translate"),
        tw: "text-[14px] font-semibold text-text",
        maxLines: 1,
      }),
    ),
    h(
      "Row",
      { tw: "items-center gap-1 shrink-0" },
      styleSelect("panel-style"),
      langSelect("panel-lang"),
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
  const count = state.draft.trim().length;
  return h(
    "Column",
    { tw: "w-full px-5 pt-2 pb-2 gap-2 relative" },
    state.dropHover ? dropOverlay() : null,
    h("TextAreaBase", {
      tw: "font-serif text-[17px] leading-[24px] text-text",
      key: "panel-input",
      value: state.draft,
      placeholder: tr("Type or paste text to translate…"),
      lines: [!count && state.source ? 1 : 3, 4],
      fillWidth: true,
      onChange: (value) => {
        state.draft = value;
        state.showHistory = false;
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
        text: count ? fill("{n} chars", { n: count }) : "",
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
            state.showHistory = false;
            repaint();
          },
          { disabled: !state.draft },
        ),
      ),
    ),
    state.shortcutError
      ? h("Text", { text: state.shortcutError, tw: "text-[11px] text-warning", wrap: true })
      : null,
  );
}

function footer() {
  const isBusy = busy();
  const enabled = isBusy || !!state.draft.trim();
  const label = isBusy ? tr("Stop") : tr("Translate");
  const historyLabel = state.showHistory ? tr("Back") : tr("Recent");
  return h(
    "Row",
    { tw: "w-full items-center justify-between px-5 py-2.5 gap-2 bg-[#a1844c]/[7%] rounded-b-[9px]" },
    h(
      "ButtonBase",
      {
        key: "panel-history",
        label: historyLabel,
        disabled: !state.history.length || isBusy,
        tw: "items-center gap-2 rounded py-1.5 hover:bg-surfaceHover disabled:opacity-50",
        onClick: () => {
          state.showHistory = !state.showHistory;
          repaint();
        },
      },
      icon(state.showHistory ? ICON.close : ICON.book),
      h("Text", {
        text: historyLabel,
        tw: "text-[12px] font-medium text-text",
      }),
      state.history.length && !state.showHistory
        ? h("Text", { text: String(state.history.length), tw: "text-[12px] text-textMuted tabular-nums" })
        : null,
    ),
    h(
      "ButtonBase",
      {
        key: "panel-action",
        label,
        width: ACTION_WIDTH,
        disabled: !enabled,
        onClick: isBusy ? stop : submitDraft,
        tw: "h-8 items-center justify-center gap-3 rounded-md bg-inverse hover:bg-inverse/85 pressed:bg-inverse/75 disabled:bg-text/5 shrink-0",
      },
      h("Text", {
        text: label,
        tw: `text-[13px] font-semibold ${enabled ? "text-inverseText" : "text-textMuted"}`,
      }),
      isBusy
        ? icon(ICON.stop, 16, "inverseText")
        : h("Text", {
            text: $metrix.platform === "darwin" ? "⌘ ↵" : "Ctrl ↵",
            tw: `text-[11px] font-medium ${enabled ? "text-inverseText/75" : "text-textMuted"}`,
          }),
    ),
  );
}

function resultSection() {
  if (state.status === "error") {
    return h("Column", { tw: "w-full" }, sourceBlock("panel"), errorView());
  }
  if (state.status === "idle" && !state.output) return emptyView(false);
  return h(
    "Column",
    { tw: "w-full gap-2" },
    h(
      "Row",
      { tw: "w-full items-center justify-between gap-2" },
      resultMeta(tr("Translation")),
      retryButton("panel-retry", busy()),
      copyButton("panel-copy"),
    ),
    sourceBlock("panel"),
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
      padding: [8, 0],
      radius: 4,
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
          tw: "text-[14px] font-medium text-text truncate flex-1 min-w-0",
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
      state.history.map((entry, index) => historyRow(entry, index)),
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
        ...(!state.showHistory ? { "CmdOrCtrl+R": retry } : {}),
        // 草稿非空时把 ⌘C 留给输入框选区。
        ...(state.output && !state.draft && !state.showHistory ? { "CmdOrCtrl+C": () => void copyOutput() } : {}),
        ...(state.showHistory || state.draft
          ? {
              Escape: () => {
                if (state.showHistory) state.showHistory = false;
                else state.draft = "";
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
      rule(),
      h(
        "Scroll",
        {
          key: state.showHistory ? "panel-list" : `panel-scroll-${state.renderKey}`,
          grow: 1,
          minHeight: 0,
          fillWidth: true,
          padding: [10, 20, 16, 20],
        },
        state.showHistory ? historySection() : resultSection(),
      ),
      footer(),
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
        if (index === 0) {
          clearHistory();
          state.showHistory = false;
        }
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
