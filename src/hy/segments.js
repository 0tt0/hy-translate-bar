// 分段：按空行切段落，超长段落再按换行 / 句读切到上限以内（纯函数）。

import { MAX_CHARS } from "../constants.js";

const BREAKS = ["。", "！", "？", "；", ". ", "! ", "? ", "; "];

function cutAt(text, limit) {
  const newline = text.lastIndexOf("\n", limit);
  if (newline >= limit / 2) return newline;
  for (const mark of BREAKS) {
    const at = text.lastIndexOf(mark, limit);
    if (at >= limit / 2) return at + mark.length;
  }
  return limit;
}

export function splitSegments(text, max = MAX_CHARS) {
  const source = String(text ?? "").replace(/\r\n/g, "\n").trim();
  if (!source) return [];
  if (source.length <= max) return [source];

  const segments = [];
  for (const paragraph of source.split(/\n{2,}/)) {
    let rest = paragraph.trim();
    while (rest.length > max) {
      const cut = cutAt(rest, max);
      segments.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    if (rest) segments.push(rest);
  }
  return segments.filter(Boolean);
}
