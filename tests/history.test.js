import test from "node:test";
import assert from "node:assert/strict";
import { state } from "../src/state.js";
import { loadHistory, pushHistory, clearHistory } from "../src/history.js";
import { HISTORY_KEY, HISTORY_MAX, HISTORY_FIELD_MAX } from "../src/constants.js";

const memory = new Map();
globalThis.localStorage = {
  getItem: (key) => (memory.has(key) ? memory.get(key) : null),
  setItem: (key, value) => memory.set(key, String(value)),
  removeItem: (key) => memory.delete(key),
};

const entry = (over = {}) => ({
  source: "hello",
  output: "你好",
  target: "zh",
  style: "default",
  scene: "web_auto",
  detected: { code: "en", label: "英语" },
  word: null,
  ...over,
});

function fresh() {
  memory.clear();
  state.history = [];
  state.historyLoaded = false;
}

test("空存储正常启动", () => {
  fresh();
  loadHistory();
  assert.deepEqual(state.history, []);
});

test("损坏的存储按空历史启动", () => {
  fresh();
  memory.set(HISTORY_KEY, "{not json");
  loadHistory();
  assert.deepEqual(state.history, []);
});

test("丢弃形状不对的条目", () => {
  fresh();
  memory.set(HISTORY_KEY, JSON.stringify([{ source: "a", output: "b" }, { source: 1 }, null, "x"]));
  loadHistory();
  assert.equal(state.history.length, 1);
  assert.equal(state.history[0].source, "a");
});

test("push 追加到最前并写入存储", () => {
  fresh();
  loadHistory();
  pushHistory(entry());
  pushHistory(entry({ source: "world", output: "世界" }));
  assert.deepEqual(state.history.map((item) => item.source), ["world", "hello"]);
  assert.equal(JSON.parse(memory.get(HISTORY_KEY)).length, 2);
  assert.equal(state.history[0].detected, "en");
});

test("同一「原文 + 目标 + 风格 + 场景」的旧记录被顶掉", () => {
  fresh();
  loadHistory();
  pushHistory(entry({ output: "旧" }));
  pushHistory(entry({ output: "新" }));
  assert.equal(state.history.length, 1);
  assert.equal(state.history[0].output, "新");

  pushHistory(entry({ style: "academic" }));
  assert.equal(state.history.length, 2);
});

test("有界：最多保留 HISTORY_MAX 条", () => {
  fresh();
  loadHistory();
  for (let i = 0; i < HISTORY_MAX + 5; i++) pushHistory(entry({ source: `s${i}` }));
  assert.equal(state.history.length, HISTORY_MAX);
  assert.equal(state.history[0].source, `s${HISTORY_MAX + 4}`);
});

test("字段截断，词条最多保留 3 个义项", () => {
  fresh();
  loadHistory();
  pushHistory(
    entry({
      source: "x".repeat(HISTORY_FIELD_MAX + 100),
      word: {
        pronunciation: "p".repeat(HISTORY_FIELD_MAX + 10),
        senses: Array.from({ length: 6 }, (_, i) => ({ pos: "n", definition: `d${i}`, exampleSource: "s" })),
      },
    }),
  );
  const item = state.history[0];
  assert.equal(item.source.length, HISTORY_FIELD_MAX);
  assert.equal(item.word.pronunciation.length, HISTORY_FIELD_MAX);
  assert.equal(item.word.senses.length, 3);
});

test("空原文且空译文不写入", () => {
  fresh();
  loadHistory();
  pushHistory(entry({ source: "", output: "" }));
  assert.equal(state.history.length, 0);
});

test("clear 清空内存与存储", () => {
  fresh();
  loadHistory();
  pushHistory(entry());
  clearHistory();
  assert.deepEqual(state.history, []);
  assert.equal(JSON.parse(memory.get(HISTORY_KEY)).length, 0);
});

test("word.senses 被改坏成非数组时不抛，按空义项写入", () => {
  fresh();
  loadHistory();
  pushHistory(entry({ source: "run", output: "跑", word: { pronunciation: "/rʌn/", senses: "not-an-array" } }));
  assert.equal(state.history.length, 1);
  assert.deepEqual(state.history[0].word.senses, []);
});
