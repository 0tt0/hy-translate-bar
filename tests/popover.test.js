import test from "node:test";
import assert from "node:assert/strict";
import { state } from "../src/state.js";
import { togglePin } from "../src/popover.js";

const calls = [];
let results = [];
let painted = 0;
let supported = true;

globalThis.$metrix = {
  invalidate: () => {
    painted += 1;
  },
  caniuse: async () => supported,
  selectionPopover: {
    setPinned: async (pinned) => {
      calls.push(pinned);
      return results.shift() ?? null;
    },
  },
};

test("固定 / 取消固定：按宿主返回的状态镜像，而不是把对象当布尔", async () => {
  state.pinned = true;
  calls.length = 0;
  results = [{ open: true, pinned: false }];
  await togglePin();
  assert.deepEqual(calls, [false]);
  assert.equal(state.pinned, false);

  state.pinned = false;
  calls.length = 0;
  results = [{ open: true, pinned: true }];
  await togglePin();
  assert.deepEqual(calls, [true]);
  assert.equal(state.pinned, true);
});

test("镜像宿主返回的 pinned，而不是照抄请求值", async () => {
  state.pinned = false;
  calls.length = 0;
  results = [{ open: true, pinned: false }]; // 宿主拒绝了固定请求
  await togglePin();
  assert.deepEqual(calls, [true]);
  assert.equal(state.pinned, false);
});

test("连点读当前值：两次点击发出相反的操作，迟到的响应不覆盖最终状态", async () => {
  state.pinned = false;
  calls.length = 0;
  results = [{ open: true, pinned: true }, { open: true, pinned: false }];
  await Promise.all([togglePin(), togglePin()]);
  assert.deepEqual(calls, [true, false]);
  assert.equal(state.pinned, false);
});

test("宿主返回空（不支持 / 调用失败）时回滚本地状态", async () => {
  state.pinned = false;
  calls.length = 0;
  results = [null];
  await togglePin();
  assert.deepEqual(calls, [true]);
  assert.equal(state.pinned, false);

  supported = false;
  calls.length = 0;
  await togglePin();
  assert.deepEqual(calls, []);
  assert.equal(state.pinned, false);
  supported = true;
});

test("切换后请求重绘", async () => {
  state.pinned = false;
  results = [{ open: true, pinned: true }];
  const before = painted;
  await togglePin();
  assert.ok(painted > before);
});
