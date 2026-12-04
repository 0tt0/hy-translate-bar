import test from "node:test";
import assert from "node:assert/strict";
import { splitSegments } from "../src/hy/segments.js";

test("空输入返回空数组", () => {
  assert.deepEqual(splitSegments(""), []);
  assert.deepEqual(splitSegments("   \n\n  "), []);
  assert.deepEqual(splitSegments(null), []);
});

test("不超上限时整段返回", () => {
  assert.deepEqual(splitSegments("hello", 10), ["hello"]);
  assert.deepEqual(splitSegments("  hello  ", 10), ["hello"]);
  assert.deepEqual(splitSegments("a\r\nb", 10), ["a\nb"]);
});

test("按空行切段落", () => {
  assert.deepEqual(splitSegments("a\n\nb\n\n\nc", 4), ["a", "b", "c"]);
});

test("超长段落按句读切，且每段不超过上限", () => {
  const text = `${"a".repeat(60)}. ${"b".repeat(60)}. ${"c".repeat(60)}`;
  const parts = splitSegments(text, 100);
  assert.ok(parts.length >= 2);
  for (const part of parts) assert.ok(part.length <= 100, `段过长：${part.length}`);
  assert.equal(parts.join(""), text.replace(/\s+/g, ""));
});

test("没有句读时硬切，且不会死循环", () => {
  const text = "x".repeat(250);
  const parts = splitSegments(text, 100);
  assert.deepEqual(parts, ["x".repeat(100), "x".repeat(100), "x".repeat(50)]);
});

test("超长段落优先在换行处切", () => {
  const text = `${"a".repeat(80)}\n${"b".repeat(80)}`;
  const parts = splitSegments(text, 100);
  assert.deepEqual(parts, ["a".repeat(80), "b".repeat(80)]);
});
