import test from "node:test";
import assert from "node:assert/strict";
import { state, applyInputs, resetResult, setFailure, clearFailure } from "../src/state.js";
import { failure } from "../src/errors.js";

let painted = 0;
globalThis.$metrix = { invalidate: () => { painted += 1; } };

test("applyInputs 幂等，并归一化非法值", () => {
  applyInputs({ targetLang: "zh-CN", style: "nope", shortcut: "  CmdOrCtrl+Shift+T  " });
  assert.deepEqual(state.inputs, { targetLang: "zh", style: "default", shortcut: "CmdOrCtrl+Shift+T" });
  applyInputs({ targetLang: "zh-CN", style: "nope", shortcut: "  CmdOrCtrl+Shift+T  " });
  assert.deepEqual(state.inputs, { targetLang: "zh", style: "default", shortcut: "CmdOrCtrl+Shift+T" });
  applyInputs(undefined);
  assert.equal(state.inputs.targetLang, "zh");
});

test("clearFailure：没有失败态时是空操作", () => {
  resetResult();
  const before = painted;
  clearFailure();
  assert.equal(state.status, "idle");
  assert.equal(state.error, null);
  assert.equal(painted, before);
});

test("clearFailure：清掉失败态并回到空闲", () => {
  resetResult();
  setFailure(failure("capture", { detail: "context canceled" }));
  assert.equal(state.status, "error");
  clearFailure();
  assert.equal(state.status, "idle");
  assert.equal(state.error, null);
});

test("clearFailure：保留已流出的译文为「已停止」", () => {
  resetResult();
  state.output = "部分译文";
  setFailure(failure("request", { detail: "HTTP 500" }));
  clearFailure();
  assert.equal(state.status, "stopped");
  assert.equal(state.output, "部分译文");
  assert.equal(state.error, null);
});
