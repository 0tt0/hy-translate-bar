import test from "node:test";
import assert from "node:assert/strict";
import { failure, reason, toFailure } from "../src/errors.js";
// 文案由 i18n 按宿主语言生成，断言要跟 tr() 走，否则在中文系统上必挂。
import { tr } from "../src/i18n.js";

test("failure 按 kind 取默认标题，也允许显式标题", () => {
  assert.equal(failure("request").title, tr("Translation failed"));
  assert.equal(failure("session").title, tr("Anonymous sign-in failed."));
  assert.equal(failure("expired").title, tr("Sign-in expired"));
  assert.equal(failure("blocked").title, tr("Content was blocked"));
  assert.equal(failure("screen-permission").title, tr("Screen recording access is off"));
  assert.equal(failure("image", { title: "No text found in the image." }).title, "No text found in the image.");
  assert.equal(failure("unknown-kind").title, tr("Translation failed"));
  assert.deepEqual(failure("request"), { kind: "request", title: tr("Translation failed"), detail: "" });
});

test("reason 带上 HTTP 状态并截断过长消息", () => {
  assert.equal(reason({ status: 500, message: "upstream exploded" }), "HTTP 500: upstream exploded");
  assert.equal(reason({ status: 500 }), "HTTP 500");
  assert.equal(reason({ status: 401, message: "HTTP 401" }), "HTTP 401");
  assert.equal(reason(new Error("boom")), "boom");
  assert.equal(reason({}), tr("Request failed. Please retry."));
  assert.equal(reason({ message: "x".repeat(300) }).length, 201);
});

test("toFailure 把请求层错误归一成面向用户的失败态", () => {
  assert.equal(toFailure({ code: "blocked" }).kind, "blocked");
  assert.equal(toFailure({ code: "blocked" }).detail, "");

  const expired = toFailure({ code: "empty" });
  assert.equal(expired.kind, "expired");
  assert.equal(expired.detail, tr("Your session expired. Retry to sign in again."));

  assert.equal(toFailure({ code: "login" }).kind, "session");
  assert.equal(toFailure({ status: 401 }).kind, "session");
  assert.equal(toFailure({ status: 403 }).kind, "session");

  const limited = toFailure({ status: 429 });
  assert.equal(limited.kind, "request");
  assert.equal(limited.detail, tr("Too many requests. Try again later."));

  const aborted = toFailure({ code: "aborted" });
  assert.equal(aborted.kind, "request");
  assert.equal(aborted.detail, tr("Request failed. Please retry."));

  const upstream = toFailure({ status: 500, message: "boom" });
  assert.equal(upstream.kind, "request");
  assert.equal(upstream.detail, "HTTP 500: boom");
});
