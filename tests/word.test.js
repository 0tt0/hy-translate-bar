import test from "node:test";
import assert from "node:assert/strict";
import { parseWord } from "../src/hy/word.js";

const envelope = {
  is_word: true,
  translated_text: "翻译",
  pronunciation: { notation: "fan1 yi4", text: "/fān yì/" },
  senses: [
    {
      pos: { code: "n", label: "名词" },
      definition: "translation",
      is_context_match: true,
      example: { source_text: "a translation", translated_text: "一份译文" },
    },
    { pos: { code: "v", label: "动词" }, definition: "to translate" },
  ],
};

test("解析词条信封", () => {
  const word = parseWord(JSON.stringify(envelope));
  assert.equal(word.text, "翻译");
  assert.equal(word.pronunciation, "/fān yì/");
  assert.equal(word.senses.length, 2);
  assert.deepEqual(word.senses[0], {
    pos: "名词",
    definition: "translation",
    contextMatch: true,
    exampleSource: "a translation",
    exampleTarget: "一份译文",
  });
  assert.equal(word.senses[1].exampleSource, "");
});

test("不是词条时返回 null", () => {
  assert.equal(parseWord("plain translation text"), null);
  assert.equal(parseWord("{ broken json"), null);
  assert.equal(parseWord(JSON.stringify({ is_word: false })), null);
  assert.equal(parseWord(JSON.stringify({ translated_text: "   " })), null);
  assert.equal(parseWord(null), null);
});

test("丢掉没有释义的义项，并限制数量", () => {
  const word = parseWord(
    JSON.stringify({
      translated_text: "x",
      senses: [{ definition: "" }, { definition: "keep" }, ...Array.from({ length: 10 }, () => ({ definition: "d" }))],
    }),
  );
  assert.equal(word.senses[0].definition, "keep");
  assert.equal(word.senses.length, 6);
});

test("容忍上游的非法 JSON（音标值缺引号）", () => {
  const broken =
    '{"is_word":true,"translated_text":"机缘巧合","pronunciation":{"notation":"ipa","text":ˌserənˈdɪpɪti},"senses":[{"pos":{"code":"noun","label":"n."},"definition":"偶然发现美好事物的运气","is_context_match":true,"example":{"source_text":"pure serendipity","translated_text":"纯属机缘巧合"}}]}';
  const word = parseWord(broken);
  assert.equal(word.text, "机缘巧合");
  assert.equal(word.pronunciation, "ˌserənˈdɪpɪti");
  assert.equal(word.senses[0].pos, "n.");
  assert.equal(word.senses[0].contextMatch, true);
  assert.equal(word.senses[0].exampleTarget, "纯属机缘巧合");
});

test("仍然拒绝真正不可用的输入", () => {
  assert.equal(parseWord('{"is_word":true}'), null);
  assert.equal(parseWord('{"translated_text":"x"'), null);
  assert.equal(parseWord(""), null);
});

test("渐进解析：译文先出，义项随流补齐", async () => {
  const { parseWordPartial } = await import("../src/hy/word.js");
  const stream =
    '{"is_word":true,"translated_text":"机缘巧合","pronunciation":{"notation":"ipa","text":ˌserənˈdɪpɪti},' +
    '"senses":[{"pos":{"code":"noun","label":"n."},"definition":"偶然的运气"},' +
    '{"pos":{"code":"noun","label":"n."},"definition":"意外发现"}]}';

  // 还没有译文 → null，调用方继续显示「查词中…」
  assert.equal(parseWordPartial('{"is_word":true'), null);
  assert.equal(parseWordPartial('{"is_word":true,"translated_text":"机缘'), null);

  // 译文闭合后立即可用，音标与义项还是空的
  const first = parseWordPartial(stream.slice(0, 60));
  assert.equal(first.text, "机缘巧合");
  assert.equal(first.senses.length, 0);

  // 音标闭合后可读
  const withIpa = parseWordPartial(stream.slice(0, 100));
  assert.equal(withIpa.pronunciation, "ˌserənˈdɪpɪti");

  // 每闭合一个义项对象就多一条
  const one = parseWordPartial(stream.slice(0, stream.indexOf('"definition":"偶然的运气"') + 30));
  assert.equal(one.senses.length, 1);
  assert.equal(one.senses[0].definition, "偶然的运气");

  const full = parseWordPartial(stream);
  assert.equal(full.senses.length, 2);
  assert.equal(full.senses[1].definition, "意外发现");
});

test("渐进解析不把字符串里的括号当成结构", async () => {
  const { parseWordPartial } = await import("../src/hy/word.js");
  const tricky =
    '{"translated_text":"括号","senses":[{"definition":"含 { } 与 \\" 引号的释义"},{"definition":"第二条"}]}';
  const word = parseWordPartial(tricky);
  assert.equal(word.senses.length, 2);
  assert.equal(word.senses[0].definition, '含 { } 与 " 引号的释义');
});
