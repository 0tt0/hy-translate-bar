// SSE 帧解析：纯函数（只改传入的累加器），无 I/O。

import { detectedInfo } from "../langs.js";

export const newResult = () => ({ text: "", detected: null, error: "", blocked: false });

/**
 * 解析一帧，返回 { done, delta, detected }：
 * - delta：本帧新增的译文
 * - detected：本帧首次出现的语言
 * - done：流已结束（[DONE] 或 finish_reason=stop）
 */
export function parseFrame(frame, out) {
  let done = false;
  let delta = "";
  let detected = null;

  for (const line of String(frame).split(/\r?\n/)) {
    if (!line.startsWith("data:")) continue;
    const payload = line.slice(5).trim();
    if (!payload) continue;
    if (payload === "[DONE]") {
      done = true;
      continue;
    }
    let data;
    try {
      data = JSON.parse(payload);
    } catch {
      continue;
    }
    if (data?.error) {
      // 上游的 error 可能是字符串，也可能是 { message } 或 { type, code }：不要拼出 "[object Object]"
      const err = data.error;
      const text = typeof err === "string" ? err : err.message || err.type || err.code || "";
      out.error = String(text || "upstream error");
      continue;
    }
    if (!out.detected) {
      const info = detectedInfo(data?.detected_language);
      if (info.code) {
        out.detected = info;
        detected = info;
      }
    }
    const choice = data?.choices?.[0];
    const piece = choice?.delta?.content;
    if (typeof piece === "string" && piece) delta += piece;
    const finish = choice?.finish_reason;
    if (finish === "stop") done = true;
    else if (finish === "content_filter") out.blocked = true;
    else if (finish === "error") out.error ||= "upstream finish_reason=error";
  }

  out.text += delta;
  return { done, delta, detected };
}
