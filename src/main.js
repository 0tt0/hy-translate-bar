// Worker 入口：scheduled / event / render。事件处理保持扁平的分发表。

import { state, applyInputs, repaint, resetUi } from "./state.js";
import { loadHistory } from "./history.js";
import { probeCapabilities } from "./capabilities.js";
import { translate, stop } from "./translate.js";
import { syncPinned } from "./popover.js";
import { syncShortcut, releaseShortcut, triggerShortcut } from "./shortcut.js";
import { stopSpeaking } from "./speech.js";
import { SCENES } from "./langs.js";
import { renderPanel } from "./ui/panel.js";
import { renderPopover } from "./ui/popover.js";
import { trayNode } from "./ui/tray.js";

/** 每个钩子都能安全重入：应用设置值（幂等）+ 首次读取历史。 */
const hydrate = (env) => {
  applyInputs(env?.inputs);
  loadHistory();
};

const handlers = {
  "selection-action": (payload) => {
    applyInputs(payload?.inputs);
    translate({
      text: payload?.text ?? "",
      scene: payload?.id === "word" ? SCENES.word : SCENES.selection,
      sourceApp: payload?.app || "",
      truncated: !!payload?.truncated,
      keepAlive: payload?.waitUntil,
    });
  },

  shortcut: () => void triggerShortcut(),

  selectionPopover: (payload) => {
    if (payload?.open !== false) return;
    syncPinned(false);
    state.showSource = false;
    repaint();
  },

  lifecycle: (payload) => {
    switch (payload?.type) {
      case "start":
        void syncShortcut(state.inputs.shortcut);
        void probeCapabilities();
        break;
      case "expand":
        void probeCapabilities();
        break;
      case "collapse":
        state.dropHover = false;
        state.confirmClear = false;
        state.showHistory = false;
        repaint();
        break;
      case "stop":
        stop();
        resetUi();
        void stopSpeaking();
        void releaseShortcut();
        break;
    }
  },
};

export default {
  async scheduled(env) {
    hydrate(env);
    await Promise.all([syncShortcut(state.inputs.shortcut), probeCapabilities()]);
  },

  event(name, payload) {
    hydrate(payload);
    handlers[name]?.(payload);
  },

  render(env) {
    hydrate(env);
    return {
      tray: trayNode(),
      panel: renderPanel(),
      selectionPopover: renderPopover(),
    };
  },
};
