// 全局快捷键：注册 / 释放，以及触发后的「读选区 → 翻译 → 弹浮窗」。

import { state, repaint } from "./state.js";
import { SCENES } from "./langs.js";
import { can, log, openPanel, openPopover, readSelection, quietAsync } from "./host.js";
import { translate } from "./translate.js";
import { syncPinned } from "./popover.js";
import { fill } from "./i18n.js";

let registered = "";

export async function syncShortcut(accelerator) {
  const wanted = String(accelerator ?? "").trim();
  if (wanted === registered) return;

  state.shortcutError = "";
  if (!(await can("shortcut"))) {
    registered = "";
    return repaint();
  }
  await releaseShortcut();
  if (wanted) {
    try {
      await $metrix.registerShortcut(wanted);
      registered = wanted;
    } catch (err) {
      state.shortcutError = fill("Shortcut unavailable: {err}", { err: String(err?.message ?? err) });
      log("hy-translate shortcut failed:", String(err));
    }
  }
  repaint();
}

export async function releaseShortcut() {
  if (!registered) return;
  const previous = registered;
  registered = "";
  await quietAsync(() => $metrix.unregisterShortcut(previous));
}

/** 有选区：直接翻译并弹浮窗；没有选区：打开面板。 */
export async function triggerShortcut() {
  const selection = await readSelection();
  const text = String(selection?.text ?? "").trim();
  if (!text) return openPanel();

  translate({
    text,
    scene: SCENES.selection,
    sourceApp: selection?.app || "",
    truncated: !!selection?.truncated,
  });

  const opened = await openPopover(selection?.bounds);
  if (opened) {
    syncPinned(opened.pinned);
    repaint();
  } else {
    await openPanel();
  }
}
