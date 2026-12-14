// 划词浮窗：可拖动头部、原文块、结果正文、底部状态与操作。

import { state, busy } from "../state.js";
import { retry } from "../translate.js";
import { copyOutput } from "../clipboard.js";
import { togglePin, closePopover } from "../popover.js";
import { POPOVER } from "../constants.js";
import { tr } from "../i18n.js";
import { ICON } from "../icons.js";
import { h, iconButton, toast, brandIcon, rule, SURFACE } from "./node.js";
import { langSelect, styleSelect } from "./selects.js";
import {
  resultMeta,
  resultBody,
  sourceBlock,
  errorView,
  emptyView,
  retryButton,
  stopButton,
  copyButton,
} from "./result.js";

export function renderPopover() {
  const isBusy = busy();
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
      { dragWindow: true, tw: "w-full items-center justify-between px-5 pt-4 pb-3 gap-2" },
      h(
        "Row",
        { tw: "items-center gap-1.5 min-w-0" },
        brandIcon(),
        styleSelect("pop-style"),
        langSelect("pop-lang"),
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
    rule(),
    h(
      "Scroll",
      {
        key: `pop-scroll-${state.renderKey}`,
        grow: 1,
        minHeight: 0,
        fillWidth: true,
        paddingX: 20,
        paddingY: 12,
      },
      h(
        "Column",
        { tw: "w-full gap-3" },
        sourceBlock("pop"),
        state.status === "error" ? errorView() : resultBody("pop") || emptyView(true),
      ),
    ),
    // 底部状态与操作
    h(
      "Row",
      { tw: "w-full items-center justify-between px-5 py-2.5 gap-2 bg-[#a1844c]/[7%] rounded-b-[9px]" },
      resultMeta(),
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
