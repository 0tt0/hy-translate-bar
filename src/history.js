// 历史：localStorage 里的有界列表（最近 HISTORY_MAX 条）。空存储或损坏时按空历史启动。

import { HISTORY_KEY, HISTORY_MAX, HISTORY_FIELD_MAX, HISTORY_SENSES_MAX } from "./constants.js";
import { state } from "./state.js";

const store = () => (typeof localStorage === "undefined" ? null : localStorage);

const cut = (value) => String(value ?? "").slice(0, HISTORY_FIELD_MAX);

function trimWord(word) {
  if (!word) return null;
  return {
    pronunciation: cut(word.pronunciation),
    // 存储可能被外部改坏：senses 不是数组时按空处理，别让 pushHistory 抛
    senses: (Array.isArray(word.senses) ? word.senses : []).slice(0, HISTORY_SENSES_MAX).map((sense) => ({
      pos: cut(sense.pos),
      definition: cut(sense.definition),
      contextMatch: !!sense.contextMatch,
      exampleSource: cut(sense.exampleSource),
      exampleTarget: cut(sense.exampleTarget),
    })),
  };
}

const isEntry = (item) =>
  !!item && typeof item.source === "string" && typeof item.output === "string";

function save() {
  try {
    store()?.setItem(HISTORY_KEY, JSON.stringify(state.history));
  } catch {
    /* 存储不可用：只保留内存态 */
  }
}

/** 首次调用时从存储读取；之后是空操作。 */
export function loadHistory() {
  if (state.historyLoaded) return;
  state.historyLoaded = true;
  try {
    const parsed = JSON.parse(store()?.getItem(HISTORY_KEY) ?? "null");
    if (Array.isArray(parsed)) state.history = parsed.filter(isEntry).slice(0, HISTORY_MAX);
  } catch {
    /* 损坏：按空历史启动 */
  }
}

/** 追加一条；同一「原文 + 目标语言 + 风格 + 场景」的旧记录会被顶掉。 */
export function pushHistory(entry) {
  const item = {
    source: cut(entry.source),
    output: cut(entry.output),
    target: cut(entry.target),
    style: cut(entry.style),
    scene: cut(entry.scene),
    detected: cut(entry.detected?.code),
    word: trimWord(entry.word),
    at: Date.now(),
  };
  if (!item.source && !item.output) return;
  const same = (old) =>
    old.source === item.source &&
    old.target === item.target &&
    old.style === item.style &&
    old.scene === item.scene;
  state.history = [item, ...state.history.filter((old) => !same(old))].slice(0, HISTORY_MAX);
  save();
}

export function clearHistory() {
  state.history = [];
  save();
}
