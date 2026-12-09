// 划词浮窗的固定 / 关闭：宿主是 pinned 的唯一事实来源，这里只做镜像。
// 镜像的写入全部走 syncPinned，并用代次丢弃迟到的 setPinned 响应（连点、先关窗后返回）。

import { state, repaint } from "./state.js";
import { setPinned, closePopover } from "./host.js";

let pinSeq = 0;

/** 用宿主返回的 / 事件携带的 pinned 值写回镜像；任何在途的 togglePin 响应随即作废。 */
export function syncPinned(value) {
  pinSeq += 1;
  state.pinned = !!value;
}

export async function togglePin() {
  // 先乐观取反再等宿主：宿主会把连点放进同一批回调、中间不重渲染，
  // 等响应后再翻转会让第二次点击读到旧值，发出与第一次相同的操作。
  const seq = ++pinSeq;
  const want = !state.pinned;
  state.pinned = want;
  repaint();
  // 返回的是 { open, pinned } 状态对象，镜像要读它的 pinned 字段，不能整个对象当布尔。
  const next = await setPinned(want);
  if (seq !== pinSeq) return; // 已有更新的点击或关闭事件写回过镜像
  state.pinned = next ? !!next.pinned : !want;
  repaint();
}

export { closePopover };
