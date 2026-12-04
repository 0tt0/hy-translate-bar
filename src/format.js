// 纯格式化工具，不依赖宿主 API。

/** 折叠空白并截断，用于单行摘要。 */
export function clip(text, max) {
  const flat = String(text ?? "").replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max)}…` : flat;
}

/** 耗时：不足 1 秒用毫秒，否则用秒（12000 ms → "12.0 s"）。 */
export function duration(ms) {
  const value = Number(ms) || 0;
  return value < 1000 ? `${Math.round(value)} ms` : `${(value / 1000).toFixed(1)} s`;
}
