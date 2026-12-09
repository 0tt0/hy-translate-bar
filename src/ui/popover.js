// 划词浮窗：可拖动头部、原文块、结果正文、底部状态与操作。

import { state, busy } from "../state.js";
import { retry } from "../translate.js";
import { copyOutput } from "../clipboard.js";
import { togglePin, closePopover } from "../popover.js";
import { POPOVER } from "../constants.js";
import { tr } from "../i18n.js";
import { ICON } from "../icons.js";
import { h, iconButton, toast, SURFACE } from "./node.js";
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

export function renderPopover() {
  const meta = metaText();
  const isBusy = busy();
  const source = sourceBlock("pop", [], { padX: 8 });
  const pinHint = $metrix.platform === "darwin" ? "⌘⇧P" : "Ctrl+Shift+P";

  return h(
    "Column",
    {
      key: "hy-popover",
      width: POPOVER.width,
      height: POPOVER.height,
      minHeight: 0,
      fontSize: 13,
      textColor: "text",
      tw: SURFACE,
      shortcuts: {
        "CmdOrCtrl+C": () => void copyOutput(),
        "CmdOrCtrl+R": retry,
        "CmdOrCtrl+Shift+P": () => void togglePin(),
      },
    },
    // 可拖动头部
    h(
      "Row",
      { dragWindow: true, tw: "w-full items-center justify-between px-4 pt-3 pb-2 gap-2" },
      h(
        "Row",
        { tw: "items-center gap-1.5 min-w-0" },
        styleSelect("pop-style", 96),
        langSelect("pop-lang", 112),
      ),
      h(
        "Row",
        { tw: "items-center gap-1 shrink-0" },
        iconButton(
          "pop-pin",
          state.pinned ? ICON.pinFill : ICON.pin,
          state.pinned ? tr("Unpin") : tr("Pin"),
          () => void togglePin(),
          { active: state.pinned, shortcut: pinHint },
        ),
        iconButton("pop-close", ICON.close, tr("Close"), () => void closePopover()),
      ),
    ),
    h("Divider"),
    // 原文块：外层 px-2 + 按钮 padX 8 = 文本内缩 16px；悬停高亮块对称地向外多占 8px。
    source ? h("Column", { tw: "w-full px-2 py-2" }, source) : null,
    h(
      "Scroll",
      { key: "pop-scroll", grow: 1, minHeight: 0, fillWidth: true, paddingX: 16, paddingY: 10 },
      state.status === "error" ? errorView(true) : resultBody("pop") || emptyView(true),
    ),
    h("Divider"),
    // 底部状态与操作
    h(
      "Row",
      { tw: "w-full items-center justify-between px-4 py-2.5 gap-2" },
      h("Text", {
        text: meta,
        tooltip: meta,
        tw: "text-[11px] text-textMuted truncate tabular-nums min-w-0 flex-1",
        maxLines: 1,
      }),
      h(
        "Row",
        { tw: "items-center gap-1 shrink-0" },
        isBusy ? stopButton("pop-stop") : retryButton("pop-retry", !state.source),
        copyButton("pop-copy"),
      ),
    ),
    toast(),
  );
}
