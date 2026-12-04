import test from "node:test";
import assert from "node:assert/strict";
import { normalizeLang, isStyle, pickAutoTarget, langLabel, detectedInfo, LANGS, STYLES, SCENES } from "../src/langs.js";

test("normalizeLang 接受上游码、别名与 BCP 47 基础码", () => {
  assert.equal(normalizeLang("zh"), "zh");
  assert.equal(normalizeLang("zh-CN"), "zh");
  assert.equal(normalizeLang("zh-Hant"), "zh-TR");
  assert.equal(normalizeLang("zh-TW"), "zh-TR");
  assert.equal(normalizeLang("PT-br"), "pt");
  assert.equal(normalizeLang("zh-HK"), "zh-TR");
  assert.equal(normalizeLang("in"), "id");
  assert.equal(normalizeLang("tl"), "fil");
  assert.equal(normalizeLang("in"), "id");
  assert.equal(normalizeLang("en-US"), "en");
  assert.equal(normalizeLang("auto"), "auto");
  assert.equal(normalizeLang("AUTO"), "auto");
  assert.equal(normalizeLang(""), "auto");
  assert.equal(normalizeLang(null), "auto");
});

test("normalizeLang 对未知语言码原样返回（交给上游报错）", () => {
  assert.equal(normalizeLang("klingon"), "klingon");
});

test("isStyle 只认已登记的风格", () => {
  for (const style of STYLES) assert.equal(isStyle(style.value), true);
  assert.equal(isStyle("nope"), false);
  assert.equal(isStyle(undefined), false);
});

test("pickAutoTarget：默认译为界面语言，原文已是界面语言时译为对照语言", () => {
  assert.equal(pickAutoTarget("hello world", "zh-Hans"), "zh");
  assert.equal(pickAutoTarget("你好世界", "zh-Hans"), "en");
  assert.equal(pickAutoTarget("hello world", "en"), "zh");
  // 英文界面 + 日文原文：译为界面语言（英文）
  assert.equal(pickAutoTarget("こんにちは", "en"), "en");
  assert.equal(pickAutoTarget("hello world", "ja"), "ja");
  assert.equal(pickAutoTarget("こんにちは", "ja"), "en");
  assert.equal(pickAutoTarget("안녕하세요", "ko"), "en");
  assert.equal(pickAutoTarget("你好", "zh-Hant"), "en");
  // 没有可识别文字时按界面语言
  assert.equal(pickAutoTarget("12345 !!!", "zh-Hans"), "zh");
  assert.equal(pickAutoTarget("", "en"), "en");
});

test("langLabel 返回本地化名称，未知语言码返回空串", () => {
  assert.equal(langLabel("en", true), "英语");
  assert.equal(langLabel("en", false), "English");
  assert.equal(langLabel("zh-TR", true), "繁体中文");
  assert.equal(langLabel("klingon", true), "");
});

test("detectedInfo 兼容字符串与对象两种上游形状", () => {
  assert.deepEqual(detectedInfo("en"), { code: "en", label: "" });
  assert.deepEqual(detectedInfo({ code: "en", label: "英语", prob: 0.9 }), { code: "en", label: "英语" });
  assert.deepEqual(detectedInfo(null), { code: "", label: "" });
  assert.deepEqual(detectedInfo({ code: 1 }), { code: "", label: "" });
});

test("数据表完整：38 个语言、9 个风格、3 个场景", () => {
  assert.equal(LANGS.length, 38);
  assert.equal(STYLES.length, 9);
  assert.deepEqual(Object.keys(SCENES).sort(), ["auto", "selection", "word"]);
  assert.equal(new Set(LANGS.map((item) => item.code)).size, 38);
});
