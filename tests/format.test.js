import test from "node:test";
import assert from "node:assert/strict";
import { clip, duration } from "../src/format.js";

test("clip 折叠空白并截断", () => {
  assert.equal(clip("  a \n b  ", 10), "a b");
  assert.equal(clip("abcdef", 3), "abc…");
  assert.equal(clip("abc", 3), "abc");
  assert.equal(clip(null, 5), "");
});

test("duration：毫秒与秒", () => {
  assert.equal(duration(0), "0 ms");
  assert.equal(duration(1), "1 ms");
  assert.equal(duration(559), "559 ms");
  assert.equal(duration(999), "999 ms");
  assert.equal(duration(1000), "1.0 s");
  assert.equal(duration(12000), "12.0 s");
  assert.equal(duration(undefined), "0 ms");
});
