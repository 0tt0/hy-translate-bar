import test from "node:test";
import assert from "node:assert/strict";
import { translate } from "../src/hy/index.js";
import { SCENES } from "../src/langs.js";

const sseHeaders = { "content-type": "text/event-stream" };
const sse = (...frames) =>
  frames.map((frame) => `data: ${typeof frame === "string" ? frame : JSON.stringify(frame)}\n\n`).join("");

const ok = (text, detected = { code: "en", label: "英语" }) =>
  new Response(
    sse(
      { detected_language: detected, choices: [{ delta: { content: text } }] },
      { choices: [{ finish_reason: "stop" }] },
      "[DONE]",
    ),
    { headers: sseHeaders },
  );

const empty = () => new Response(sse("[DONE]"), { headers: sseHeaders });

let logins = 0;
let queue = [];
const calls = [];

globalThis.fetch = async (url, init = {}) => {
  if (String(url).endsWith("/api/login/anon")) {
    logins += 1;
    return new Response(JSON.stringify({ userId: "u1", token: `t${logins}`, maxAge: 0 }), {
      headers: { "content-type": "application/json" },
    });
  }
  calls.push({ url: String(url), init, body: JSON.parse(init.body) });
  const next = queue.shift();
  return next ? next() : new Response("no stub", { status: 500 });
};

const beforeEach = () => {
  queue = [];
  calls.length = 0;
};

const options = (over = {}) => ({
  text: "hello",
  targetLang: "zh",
  scene: SCENES.auto,
  style: "default",
  ...over,
});

test("一次成功：带齐鉴权头，body 用上游字段，default 风格不传 style", async () => {
  beforeEach();
  queue.push(() => ok("你好"));
  const deltas = [];

  const result = await translate(options({ onDelta: (piece) => deltas.push(piece) }));

  assert.equal(result.text, "你好");
  assert.equal(result.word, null);
  assert.deepEqual(result.detected, { code: "en", label: "英语" });
  assert.deepEqual(deltas, ["你好"]);

  const [call] = calls;
  assert.equal(call.init.headers["x-source"], "pc_plugin");
  assert.equal(call.init.headers["x-id"], "u1");
  assert.match(call.init.headers["x-token"], /^t\d+$/);
  assert.deepEqual(call.body, {
    source_text: "hello",
    source_language: "auto",
    target_language: "zh",
    scene: "web_auto",
  });
});

test("风格映射到上游码，未登记的风格直通", async () => {
  beforeEach();
  queue.push(() => ok("x"));
  await translate(options({ style: "academic" }));
  assert.equal(calls[0].body.style, "academic_paper");

  beforeEach();
  queue.push(() => ok("x"));
  await translate(options({ style: "novel" }));
  assert.equal(calls[0].body.style, "novel");
});

test("401 → 重新登录后重试一次，并使用新 token", async () => {
  beforeEach();
  const before = logins;
  queue.push(() => new Response("", { status: 401 }), () => ok("你好"));

  const result = await translate(options());

  assert.equal(result.text, "你好");
  assert.equal(calls.length, 2);
  assert.equal(logins, before + 1);
  assert.notEqual(calls[0].init.headers["x-token"], calls[1].init.headers["x-token"]);
});

test("空响应 → 重新登录重试；仍然为空则报 expired", async () => {
  beforeEach();
  queue.push(empty, () => ok("你好"));
  assert.equal((await translate(options())).text, "你好");

  beforeEach();
  queue.push(empty, empty);
  await assert.rejects(translate(options()), (err) => err.code === "empty");
});

test("401 重试后仍是 401 → 抛出带 status 的 upstream 错误", async () => {
  beforeEach();
  queue.push(() => new Response("", { status: 401 }), () => new Response("", { status: 401 }));
  await assert.rejects(translate(options()), (err) => err.code === "upstream" && err.status === 401);
});

test("content_filter → blocked，且不触发重试", async () => {
  beforeEach();
  queue.push(() => new Response(sse({ choices: [{ finish_reason: "content_filter" }] }, "[DONE]"), { headers: sseHeaders }));
  await assert.rejects(translate(options()), (err) => err.code === "blocked");
  assert.equal(calls.length, 1);
});

test("上游 500 → 抛出带 status 与上游消息的 upstream 错误", async () => {
  beforeEach();
  queue.push(
    () =>
      new Response(JSON.stringify({ error: { message: "upstream exploded" } }), {
        status: 500,
        headers: { "content-type": "application/json" },
      }),
  );
  await assert.rejects(
    translate(options()),
    (err) => err.code === "upstream" && err.status === 500 && err.message === "upstream exploded",
  );
});

test("查词场景返回结构化词条", async () => {
  beforeEach();
  queue.push(() =>
    ok(
      JSON.stringify({
        translated_text: "翻译",
        pronunciation: { text: "/fān yì/" },
        senses: [{ pos: { label: "名词" }, definition: "translation" }],
      }),
    ),
  );

  const result = await translate(options({ text: "translation", scene: SCENES.word }));

  assert.equal(result.text, "翻译");
  assert.equal(result.word.pronunciation, "/fān yì/");
  assert.equal(result.word.senses[0].pos, "名词");
});

test("超长文本分段请求，并用空行拼接", async () => {
  beforeEach();
  queue.push(() => ok("第一段"), () => ok("第二段"));
  const progress = [];
  const deltas = [];

  const result = await translate(
    options({
      text: `${"a".repeat(6_000)}\n\n${"b".repeat(6_000)}`,
      onProgress: (index, total) => progress.push([index, total]),
      onDelta: (piece) => deltas.push(piece),
    }),
  );

  assert.equal(calls.length, 2);
  assert.equal(result.text, "第一段\n\n第二段");
  assert.deepEqual(progress, [
    [1, 2],
    [2, 2],
  ]);
  assert.ok(deltas.includes("\n\n"));
});

test("signal 已中止时，多段请求直接抛 aborted", async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    translate(options({ text: `${"a".repeat(6_000)}\n\n${"b".repeat(6_000)}`, signal: controller.signal })),
    (err) => err.code === "aborted",
  );
});

test("上游返回 JSON（非 SSE）也能取到译文与检测语言", async () => {
  beforeEach();
  queue.push(
    () =>
      new Response(JSON.stringify({ choices: [{ message: { content: "你好" } }], detected_language: "en" }), {
        headers: { "content-type": "application/json" },
      }),
  );

  const result = await translate(options());

  assert.equal(result.text, "你好");
  assert.deepEqual(result.detected, { code: "en", label: "" });
});

test("空文本直接返回空结果，不发请求", async () => {
  beforeEach();
  const result = await translate(options({ text: "   " }));
  assert.deepEqual(result, { text: "", word: null, detected: null });
  assert.equal(calls.length, 0);
});
