// 语言 / 风格下拉：选项来自 langs.js，取值来自 state 的会话覆盖。

import { LANGS, STYLES } from "../langs.js";
import { target, style } from "../state.js";
import { setTarget, setStyle } from "../translate.js";
import { ZH, tr } from "../i18n.js";
import { h } from "./node.js";

const options = (list) =>
  list.map((item) => ({ value: item.value ?? item.code, label: ZH ? item.zh : item.en }));

export const langSelect = (key, width) =>
  h("Select", {
    key,
    items: [{ value: "auto", label: tr("Auto") }, ...options(LANGS)],
    value: target(),
    width,
    onChange: setTarget,
  });

export const styleSelect = (key, width) =>
  h("Select", {
    key,
    items: options(STYLES),
    value: style(),
    width,
    onChange: setStyle,
  });
