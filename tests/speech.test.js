import test from "node:test";
import assert from "node:assert/strict";
import { speechLang, speechURL } from "../src/speech.js";
import { TTS_MAX } from "../src/constants.js";

test("语言码映射到发音语言", () => {
  assert.equal(speechLang("en"), "en");
  assert.equal(speechLang("zh"), "zh");
  assert.equal(speechLang("zh-TR"), "zh");
  assert.equal(speechLang("yue"), "zh");
  assert.equal(speechLang("ja"), "ja");
  assert.equal(speechLang("fil"), ""); // 未登记：交给有道自己判断
  assert.equal(speechLang(null), "");
  assert.equal(speechLang(undefined), "");
});

test("发音 URL 带编码后的词与语言", () => {
  const url = new URL(speechURL("serendipity", "en"));
  assert.equal(url.origin + url.pathname, "https://dict.youdao.com/dictvoice");
  assert.equal(url.searchParams.get("audio"), "serendipity");
  assert.equal(url.searchParams.get("le"), "en");
  assert.equal(url.searchParams.get("type"), "2");
});

test("未登记语言不带 le；中文等非 ASCII 正确编码", () => {
  assert.equal(new URL(speechURL("bonjour", "klingon")).searchParams.has("le"), false);
  const url = new URL(speechURL("你好", "zh"));
  assert.equal(url.searchParams.get("audio"), "你好");
  assert.match(url.search, /audio=%E4%BD%A0%E5%A5%BD/);
});

test("空文本与超长文本", () => {
  assert.equal(speechURL("", "en"), "");
  assert.equal(speechURL("   ", "en"), "");
  assert.equal(speechURL(null, "en"), "");
  assert.equal(new URL(speechURL("x".repeat(TTS_MAX + 40), "en")).searchParams.get("audio").length, TTS_MAX);
});
