// 语言 / 风格下拉：选项来自 langs.js，取值来自 state 的会话覆盖。

import { LANGS, STYLES } from "../langs.js";
import { target, style } from "../state.js";
import { setTarget, setStyle } from "../translate.js";
import { ZH, tr } from "../i18n.js";
import { h } from "./node.js";

const options = (list) =>
  list.map((item) => ({
    value: item.value ?? item.code,
    label: item.value === "default" ? tr("Default style") : ZH ? item.zh : item.en,
  }));

const trigger = "min-w-0 border-0 bg-transparent text-textMuted rounded px-1.5 gap-1 py-1.5 text-[12px] font-medium";

export const langSelect = (key) =>
  h("Select", {
    key,
    items: [{ value: "auto", label: tr("Auto target") }, ...options(LANGS)],
    value: target(),
    width: ZH ? 112 : 148,
    tw: trigger,
    onChange: setTarget,
  });

export const styleSelect = (key) =>
  h("Select", {
    key,
    items: options(STYLES),
    value: style(),
    width: ZH ? 86 : 128,
    tw: trigger,
    onChange: setStyle,
  });
