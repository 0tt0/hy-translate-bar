// 错误 → 面向用户的 { kind, title, detail }。文案映射只在这里，面板、浮窗、托盘共用。

import { tr } from "./i18n.js";

const TITLES = {
  request: "Translation failed",
  session: "Anonymous sign-in failed.",
  expired: "Sign-in expired",
  blocked: "Content was blocked",
  capture: "Couldn’t capture screen",
  "screen-permission": "Screen recording access is off",
  image: "Couldn’t recognize text",
  unsupported: "Couldn’t recognize text",
};

/** 构造失败态；title 省略时按 kind 取默认标题。 */
export function failure(kind, { title = "", detail = "" } = {}) {
  return { kind, title: title || tr(TITLES[kind] ?? TITLES.request), detail };
}

/** 上游 / 网络错误的可读原因：HTTP 状态 + 上游消息（过长截断）。 */
export function reason(err) {
  const status = Number(err?.status || 0);
  const raw = (typeof err === "string" ? err : String(err?.message ?? "")).trim();
  const text = raw.length > 200 ? `${raw.slice(0, 200)}…` : raw;
  if (status) {
    const label = `HTTP ${status}`;
    return text && text !== label ? `${label}: ${text}` : label;
  }
  return text || tr("Request failed. Please retry.");
}

/** 把请求层抛出的错误归一成失败态。 */
export function toFailure(err) {
  const code = err?.code;
  const status = Number(err?.status || 0);
  if (code === "blocked") return failure("blocked");
  if (code === "empty") return failure("expired", { detail: tr("Your session expired. Retry to sign in again.") });
  if (code === "aborted" || err?.name === "AbortError") return failure("request", { detail: tr("Request failed. Please retry.") });
  if (code === "login" || status === 401 || status === 403) return failure("session", { detail: reason(err) });
  if (status === 429) return failure("request", { detail: tr("Too many requests. Try again later.") });
  return failure("request", { detail: reason(err) });
}
