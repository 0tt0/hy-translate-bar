// 复制译文：成功给图标反馈，失败弹 Toast。

import { state, flashCopied, toast } from "./state.js";
import { copyText } from "./host.js";
import { tr } from "./i18n.js";

export async function copyOutput() {
  if (!state.output) return;
  if (await copyText(state.output)) flashCopied();
  else toast(tr("Couldn’t copy to clipboard."), "error");
}
