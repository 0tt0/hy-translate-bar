// 匿名会话：deviceId 固定在 Worker 生命周期内，token 只保存在模块内存里。
// Worker 重建（安装、更新、重载、App 重启）后重新登录，一次 POST，代价可忽略。

import { BASE, LOGIN_PATH, X_SOURCE, REFRESH_LEAD_MS } from "../constants.js";
import { tagged } from "./error.js";

let deviceId = null;
/** { userId, token, expiresAt }；expiresAt 为 0 表示上游没给有效期（实测 maxAge 为 0）。 */
let session = null;
let inflight = null;

const valid = () =>
  !!session?.token && (!session.expiresAt || Date.now() < session.expiresAt - REFRESH_LEAD_MS);

async function login(signal) {
  if (!deviceId) deviceId = crypto.randomUUID();
  let res;
  try {
    res = await fetch(BASE + LOGIN_PATH, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json", "x-source": X_SOURCE },
      body: JSON.stringify({ deviceId }),
      signal,
    });
  } catch (err) {
    throw tagged("login", String(err?.message || err));
  }
  if (!res.ok) {
    throw tagged("upstream", `HTTP ${res.status}`, { status: res.status });
  }
  const data = await res.json().catch(() => null);
  const userId = data?.userId ?? data?.user_id;
  const token = data?.token;
  if (typeof userId !== "string" || !userId || typeof token !== "string" || !token) {
    throw tagged("login", "Unexpected anonymous sign-in response.");
  }
  const maxAge = Number(data?.maxAge ?? data?.max_age ?? 0);
  session = {
    userId,
    token,
    expiresAt: Number.isFinite(maxAge) && maxAge > 0 ? Date.now() + maxAge * 1000 : 0,
  };
  return session;
}

/** 取一个可用会话；并发调用共享同一次登录。 */
export function authorize(signal) {
  if (valid()) return Promise.resolve(session);
  inflight ??= login(signal).finally(() => {
    inflight = null;
  });
  return inflight;
}

/** 丢弃当前会话并重新登录（同一 deviceId）。 */
export function reauthorize(signal) {
  session = null;
  return authorize(signal);
}
