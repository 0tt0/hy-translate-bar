import test from "node:test";
import assert from "node:assert/strict";
import { newResult, parseFrame } from "../src/hy/sse.js";

const frame = (...lines) => lines.map((line) => `data: ${line}`).join("\n");

test("增量译文累加，并返回本帧 delta", () => {
  const out = newResult();
  const first = parseFrame(frame(JSON.stringify({ choices: [{ delta: { content: "你" } }] })), out);
  assert.equal(first.delta, "你");
  assert.equal(first.done, false);

  const second = parseFrame(frame(JSON.stringify({ choices: [{ delta: { content: "好" } }] })), out);
  assert.equal(second.delta, "好");
  assert.equal(out.text, "你好");
});

test("detected_language 只上报一次", () => {
  const out = newResult();
  const first = parseFrame(
    frame(JSON.stringify({ detected_language: { code: "en", label: "英语" }, choices: [{ delta: { content: "a" } }] })),
    out,
  );
  assert.deepEqual(first.detected, { code: "en", label: "英语" });

  const second = parseFrame(
    frame(JSON.stringify({ detected_language: { code: "ja", label: "日语" }, choices: [{ delta: {} }] })),
    out,
  );
  assert.equal(second.detected, null);
  assert.deepEqual(out.detected, { code: "en", label: "英语" });
});

test("[DONE] 与 finish_reason=stop 都结束流", () => {
  const a = newResult();
  assert.equal(parseFrame(frame(JSON.stringify({ choices: [{ finish_reason: "stop" }] })), a).done, true);
  const b = newResult();
  assert.equal(parseFrame(frame("[DONE]"), b).done, true);
});

test("finish_reason=content_filter 标记拦截；error 帧记录原因", () => {
  const blocked = newResult();
  parseFrame(frame(JSON.stringify({ choices: [{ finish_reason: "content_filter" }] })), blocked);
  assert.equal(blocked.blocked, true);

  const errored = newResult();
  parseFrame(frame(JSON.stringify({ error: { message: "upstream exploded" } })), errored);
  assert.equal(errored.error, "upstream exploded");
});

test("忽略非 data 行、空 payload 与非法 JSON", () => {
  const out = newResult();
  const step = parseFrame("event: message\nid: 1\ndata:\ndata: {oops\n", out);
  assert.equal(step.delta, "");
  assert.equal(out.text, "");
  assert.equal(step.done, false);
});

test("一帧里可以有多条 data 行，且兼容 CRLF", () => {
  const out = newResult();
  const step = parseFrame(
    `data: ${JSON.stringify({ choices: [{ delta: { content: "a" } }] })}\r\ndata: ${JSON.stringify({ choices: [{ delta: { content: "b" } }] })}\r\n`,
    out,
  );
  assert.equal(step.delta, "ab");
});

test("error 帧：字符串、{message}、{type} 都能读出可读原因，不出现 [object Object]", () => {
  const cases = [
    [{ error: "quota exceeded" }, "quota exceeded"],
    [{ error: { message: "upstream exploded" } }, "upstream exploded"],
    [{ error: { type: "rate_limit_error" } }, "rate_limit_error"],
    [{ error: { code: "invalid_request" } }, "invalid_request"],
    [{ error: {} }, "upstream error"],
  ];
  for (const [payload, expected] of cases) {
    const out = newResult();
    parseFrame(frame(JSON.stringify(payload)), out);
    assert.equal(out.error, expected, JSON.stringify(payload));
  }
});
