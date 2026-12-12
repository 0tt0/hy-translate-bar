import test from "node:test";
import assert from "node:assert/strict";
import { state, resetResult, applyInputs } from "../src/state.js";
import { tr } from "../src/i18n.js";
import {
  translate,
  retry,
  stop,
  beginRun,
  isCurrent,
  setTarget,
  setStyle,
  submitDraft,
  restore,
} from "../src/translate.js";

const encoder = new TextEncoder();
const sseHeaders = { "content-type": "text/event-stream" };
const memory = new Map();
const bodies = [];

globalThis.localStorage = {
  getItem: (key) => (memory.has(key) ? memory.get(key) : null),
  setItem: (key, value) => memory.set(key, String(value)),
  removeItem: (key) => memory.delete(key),
};

let painted = 0;
globalThis.$metrix = {
  invalidate: () => {
    painted += 1;
  },
  caniuse: async () => true,
  log: () => {},
  platform: "darwin",
};

let logins = 0;
let queue = [];

globalThis.fetch = async (url, init = {}) => {
  if (String(url).endsWith("/api/login/anon")) {
    logins += 1;
    return new Response(JSON.stringify({ userId: "u1", token: `t${logins}`, maxAge: 0 }), {
      headers: { "content-type": "application/json" },
    });
  }
  bodies.push(JSON.parse(init.body));
  const next = queue.shift();
  return next ? next() : new Response("no stub", { status: 500 });
};

const done = (text, detected = { code: "en", label: "英语" }) =>
  new Response(
    `data: ${JSON.stringify({ detected_language: detected, choices: [{ delta: { content: text } }] })}\n\n` +
      `data: ${JSON.stringify({ choices: [{ finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
    { headers: sseHeaders },
  );

/** 手动控制的 SSE 流，用于验证「停止」与「旧请求续点」。 */
function manualStream() {
  let controller;
  const body = new ReadableStream({
    start(c) {
      controller = c;
    },
  });
  return {
    response: new Response(body, { headers: sseHeaders }),
    push(text) {
      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\n`));
    },
    finish() {
      controller.enqueue(encoder.encode("data: [DONE]\n\n"));
      controller.close();
    },
  };
}

const sleep = (ms = 15) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(predicate, timeout = 2000) {
  const started = Date.now();
  while (!predicate()) {
    if (Date.now() - started > timeout) throw new Error("等待超时");
    await sleep(5);
  }
}

function fresh() {
  resetResult();
  state.draft = "";
  state.targetOverride = null;
  state.styleOverride = null;
  state.history = [];
  state.historyLoaded = true;
  state.pinned = false;
  state.error = null;
  state.toast = null;
  state.shortcutError = "";
  applyInputs({ targetLang: "auto", style: "default", shortcut: "" });
  queue = [];
  bodies.length = 0;
  painted = 0;
}

test("翻译成功：done + 译文 + 检测语言 + 历史", async () => {
  fresh();
  queue.push(() => done("你好"));

  await translate({ text: "hello" });

  assert.equal(state.status, "done");
  assert.equal(state.output, "你好");
  assert.deepEqual(state.detected, { code: "en", label: "英语" });
  assert.equal(state.error, null);
  assert.ok(state.elapsedMs >= 1);
  assert.equal(state.history.length, 1);
  assert.equal(state.history[0].source, "hello");
  assert.equal(state.history[0].target, "zh");
  assert.ok(painted > 0);
});

test("空文本不发起请求", () => {
  fresh();
  assert.equal(translate({ text: "   " }), undefined);
  assert.equal(state.status, "idle");
  assert.equal(bodies.length, 0);
});

test("停止：保留已流出的译文，状态为 stopped", async () => {
  fresh();
  const stream = manualStream();
  queue.push(() => stream.response);

  const task = translate({ text: "hello" });
  await sleep();
  stream.push("你");
  await waitFor(() => state.output === "你");
  assert.equal(state.status, "streaming");

  stop();
  assert.equal(state.status, "stopped");
  stream.finish();
  await task;

  assert.equal(state.output, "你");
  assert.equal(state.status, "stopped");
  assert.equal(state.error, null);
});

test("旧请求的续点被丢弃：新请求的结果不被覆盖", async () => {
  fresh();
  const stale = manualStream();
  queue.push(() => stale.response, () => done("新结果"));

  const staleTask = translate({ text: "hello" });
  await sleep();
  stale.push("旧");
  await waitFor(() => state.output === "旧");

  await translate({ text: "world" });
  assert.equal(state.output, "新结果");
  assert.equal(state.source, "world");

  stale.finish();
  await staleTask;
  assert.equal(state.output, "新结果");
  assert.equal(state.status, "done");
});

test("beginRun 只认最新 token", () => {
  fresh();
  const first = beginRun();
  assert.equal(isCurrent(first), true);
  const second = beginRun();
  assert.equal(isCurrent(first), false);
  assert.equal(isCurrent(second), true);
});

test("retry：没有原文或正在请求时返回 false", async () => {
  fresh();
  assert.equal(retry(), false);

  const stream = manualStream();
  queue.push(() => stream.response);
  const task = translate({ text: "hello" });
  await sleep();
  assert.equal(retry(), false);
  stop();
  stream.finish();
  await task;
});

test("retry：有原文时重新请求", async () => {
  fresh();
  queue.push(() => done("你好"));
  await translate({ text: "hello" });

  queue.push(() => done("您好"));
  assert.equal(retry(), true);
  await waitFor(() => state.status === "done" && state.output === "您好");
  assert.equal(bodies.length, 2);
});

test("切换目标语言会重译；没有原文时只改会话覆盖", async () => {
  fresh();
  setTarget("ja");
  assert.equal(state.targetOverride, "ja");
  assert.equal(state.status, "idle");

  queue.push(() => done("こんにちは"));
  await translate({ text: "hello" });
  assert.equal(bodies[0].target_language, "ja");

  queue.push(() => done("こんにちは"));
  setTarget("ko");
  await waitFor(() => state.status === "done");
  assert.equal(bodies[1].target_language, "ko");
});

test("切换风格会重译", async () => {
  fresh();
  queue.push(() => done("你好"));
  await translate({ text: "hello" });

  queue.push(() => done("您好"));
  setStyle("academic");
  await waitFor(() => state.status === "done");
  assert.equal(bodies[1].style, "academic_paper");
});

test("submitDraft 翻译输入框里的草稿（去首尾空白）", async () => {
  fresh();
  state.draft = "  hello  ";
  queue.push(() => done("你好"));

  await submitDraft();

  assert.equal(state.source, "hello");
  assert.equal(state.status, "done");
});

test("restore 回填历史，并恢复目标语言与风格", () => {
  fresh();
  restore({
    source: "hello",
    output: "你好",
    target: "ja",
    style: "academic",
    scene: "web_auto",
    detected: "en",
    word: null,
  });

  assert.equal(state.status, "done");
  assert.equal(state.output, "你好");
  assert.equal(state.draft, "hello");
  assert.equal(state.source, "hello");
  assert.deepEqual(state.detected, { code: "en", label: "" });
  assert.equal(state.targetOverride, "ja");
  assert.equal(state.styleOverride, "academic");
});

test("401 归一为 session 失败态，且不再重试第三次", async () => {
  fresh();
  queue.push(() => new Response("", { status: 401 }), () => new Response("", { status: 401 }));

  await translate({ text: "hello" });

  assert.equal(state.status, "error");
  assert.equal(state.error.kind, "session");
  assert.equal(state.error.title, tr("Anonymous sign-in failed."));
  assert.equal(bodies.length, 2);
  assert.equal(state.history.length, 0);
});

test("keepAlive 收到任务 promise", async () => {
  fresh();
  queue.push(() => done("你好"));
  let kept = null;

  await translate({
    text: "hello",
    keepAlive: (task) => {
      kept = task;
    },
  });

  assert.ok(kept instanceof Promise);
});

test("系统分享的文本复用翻译流程，打开面板并保活到结果返回", async () => {
  const { default: dashboard } = await import("../src/main.js");
  let task;
  let opened = 0;
  globalThis.$metrix.panel = { open: () => { opened++; } };
  queue = [() => done("你好")];
  dashboard.event("share-action", {
    id: "translate-share", sourceApp: "Notes", items: [{ type: "text", text: "Hello" }],
    waitUntil: promise => { task = promise; },
  });
  assert.ok(task);
  await task;
  assert.equal(opened, 1);
  assert.equal(state.source, "Hello");
  assert.equal(state.sourceApp, "Notes");
  assert.equal(state.output, "你好");
});
