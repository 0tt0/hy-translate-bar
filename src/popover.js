// 划词浮窗的固定 / 关闭：宿主是 pinned 的唯一事实来源，这里只做镜像。

import { state, repaint } from "./state.js";
import { setPinned, closePopover } from "./host.js";

export async function togglePin() {
  const pinned = await setPinned(!state.pinned);
  if (pinned == null) return;
  state.pinned = !!pinned;
  repaint();
}

export { closePopover };
