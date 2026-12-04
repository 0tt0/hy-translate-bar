// 上游翻译请求：统一重试（401/403 或空响应 → 重新登录一次）、SSE 读取、分段拼接。

import { BASE, TRANSLATE_PATH, X_SOURCE } from "../constants.js";
import { SCENES, STYLE_CODES, detectedInfo } from "../langs.js";
import { authorize, reauthorize } from "./session.js";
import { tagged } from "./error.js";
import { newResult, parseFrame } from "./sse.js";
import { parseWord, parseWordPartial } from "./word.js";
import { splitSegments } from "./segments.js";

const FRAME_SEP = /\r?\n\r?\n/;

async function upstreamError(res) {
  const detail = await res.text().catch(() => "");
  let message = detail.slice(0, 300);
  try {
    const parsed = JSON.parse(detail);
    message = parsed?.error?.message || parsed?.message || message;
  } catch {
    /* 非 JSON：保留原文 */
  }
  return tagged("upstream", message || `HTTP ${res.status}`, { status: res.status });
}

async function readStream(res, out, hooks) {
  if (!res.body) return;
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  // 查词的响应是 JSON 信封，原始碎片不能直接给用户看，只吐「已经解析得出的词条」。
  const isWord = hooks.scene === SCENES.word;
  const emit = (step) => {
    if (step.delta) {
      const word = isWord ? parseWordPartial(out.text) : null;
      if (word) hooks.onWord?.(word);
      else if (!isWord) hooks.onDelta?.(step.delta);
    }
    if (step.detected) hooks.onDetected?.(step.detected);
  };

  let buffer = "";
  let finished = false;
  try {
    while (!finished) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let match;
      while ((match = FRAME_SEP.exec(buffer))) {
        const step = parseFrame(buffer.slice(0, match.index), out);
        buffer = buffer.slice(match.index + match[0].length);
        emit(step);
        if (step.done) {
          finished = true;
          break;
        }
      }
    }
    if (!finished && buffer.trim()) emit(parseFrame(buffer, out));
  } finally {
    // 未读完的响应会占住宿主的并发槽，必须 cancel。
    await reader.cancel().catch(() => {});
  }
}

async function readResult(res, hooks) {
  const out = newResult();
  if ((res.headers.get("content-type") || "").includes("application/json")) {
    const data = await res.json().catch(() => null);
    const text = data?.choices?.[0]?.message?.content ?? data?.translated_text ?? "";
    out.text = typeof text === "string" ? text : "";
    out.detected = detectedInfo(data?.detected_language);
    return out;
  }
  await readStream(res, out, hooks);
  return out;
}

function payload({ text, targetLang, scene, style }) {
  const body = { source_text: text, source_language: "auto", target_language: targetLang, scene };
  if (style && style !== "default") body.style = STYLE_CODES[style] ?? style;
  return body;
}

/** 发一次请求；401/403 返回 null，交给上层重新登录。 */
async function attempt(body, options, fresh) {
  const auth = fresh ? await reauthorize(options.signal) : await authorize(options.signal);
  const res = await fetch(BASE + TRANSLATE_PATH, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "text/event-stream",
      "x-source": X_SOURCE,
      "x-id": auth.userId,
      "x-token": auth.token,
    },
    body: JSON.stringify(body),
    signal: options.signal,
  });
  if (res.status === 401 || res.status === 403) {
    await res.body?.cancel().catch(() => {});
    return null;
  }
  if (!res.ok) throw await upstreamError(res);
  return readResult(res, options);
}

const blank = (out) => !out.text.trim() && !out.error && !out.blocked;

function settle(out, scene) {
  if (out.blocked && !out.text.trim()) throw tagged("blocked", "content blocked");
  if (out.error && !out.text.trim()) throw tagged("upstream", out.error);
  if (scene === SCENES.word) {
    // 完整解析失败（上游偶尔产出非法 JSON）时，用渐进解析兜底；仍然拿不到就退化为纯文本。
    const word = parseWord(out.text) ?? parseWordPartial(out.text);
    if (word) return { text: word.text, word, detected: out.detected };
  }
  if (!out.text.trim()) throw tagged("empty", "empty translation");
  return { text: out.text, word: null, detected: out.detected };
}

async function translateSegment(options) {
  const body = payload(options);
  let out = await attempt(body, options, false);
  // 401/403 或空响应（匿名 token 失效的两种表现）→ 重新登录后再试一次。
  if (!out || blank(out)) {
    out = await attempt(body, options, true);
    if (!out) throw tagged("upstream", "unauthorized", { status: 401 });
  }
  return settle(out, options.scene);
}

/**
 * 翻译整段文本：按上限分段，逐段请求并用空行拼接。
 * options: { text, targetLang, scene, style, signal, onDelta, onDetected, onProgress }
 */
export async function translate(options) {
  const segments = splitSegments(options.text);
  if (!segments.length) return { text: "", word: null, detected: null };
  if (segments.length === 1) return translateSegment({ ...options, text: segments[0] });

  const parts = [];
  let detected = null;
  for (const [index, segment] of segments.entries()) {
    if (options.signal?.aborted) throw tagged("aborted", "aborted");
    options.onProgress?.(index + 1, segments.length);
    if (index) options.onDelta?.("\n\n");
    const part = await translateSegment({
      ...options,
      text: segment,
      onDetected: (info) => {
        detected ??= info;
        options.onDetected?.(info);
      },
    });
    parts.push(part.text);
    detected ??= part.detected;
  }
  return { text: parts.join("\n\n"), word: null, detected };
}
