import test from "node:test";
import assert from "node:assert/strict";
import { isPermissionError } from "../src/image.js";

test("识别屏幕录制权限类错误", () => {
  for (const message of [
    "Screen Recording permission is required",
    "screen recording access denied",
    "not authorized to capture the screen",
    "The user denied screen capture",
    "TCC denied kTCCServiceScreenCapture",
    "requires screen-recording permission",
  ]) {
    assert.equal(isPermissionError(new Error(message)), true, message);
  }
});

test("非权限错误不误判", () => {
  for (const message of [
    "system operation requires a native button activation",
    "unmatched fixture system query: desktop.captureRegion",
    "capture canceled",
    "user canceled the selection",
    "",
  ]) {
    assert.equal(isPermissionError(new Error(message)), false, message);
  }
  assert.equal(isPermissionError(null), false);
  assert.equal(isPermissionError(undefined), false);
});

test("识别「取景被取消」类错误", async () => {
  const { isCanceled } = await import("../src/image.js");
  for (const message of ["context canceled", "capture cancelled", "user canceled the selection", "Canceled"]) {
    assert.equal(isCanceled(new Error(message)), true, message);
  }
  for (const message of ["Screen Recording permission is required", "system operation requires a native button activation", ""]) {
    assert.equal(isCanceled(new Error(message)), false, message);
  }
  assert.equal(isCanceled(null), false);
});

test("超限的分享图片在读取前被拒绝", async () => {
  const { translateSharedImage } = await import("../src/image.js");
  const { state } = await import("../src/state.js");
  let read = false;
  await translateSharedImage({ size: 9 * 1024 * 1024, read() { read = true; } }, "Photos");
  assert.equal(read, false);
  assert.ok(state.error);
});
