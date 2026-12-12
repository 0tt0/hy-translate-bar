// 构建：esbuild 打包 src/main.js（纯 ESM，无第三方运行时依赖），注入 .bar 模板写出 hy-translate.bar。
//   node build.mjs         构建
//   node build.mjs --check 校验仓库内 hy-translate.bar：XML 良构、CDATA 语法、apis 与调用点审计、构建新鲜度
import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { GLYPH_ICON } from "./src/icons.js";
import { LANGS, STYLES } from "./src/langs.js";
import { SELECTION_MAX, WORD_MAX } from "./src/constants.js";

const OUT = "hy-translate.bar";
const VERSION = JSON.parse(readFileSync("package.json", "utf8")).version;

// <script apis> 的唯一来源：声明必须覆盖调用点，且不留未用声明（由 auditApis 校验）。
const APIS = ["audio", "clipboard", "crypto", "desktop-capture", "localStorage", "ocr", "shell", "shortcut"];

async function bundle() {
  const result = await build({
    entryPoints: ["src/main.js"],
    bundle: true,
    format: "esm",
    target: "es2022",
    write: false,
    logLevel: "silent",
    // 第三方库（若以后引入）运行时从 esm.sh 加载，构建期保持为 import 语句。
    external: ["https://*"],
  });
  const js = result.outputFiles[0].text.trimEnd();
  if (js.includes("]]>")) throw new Error("esbuild 产物包含 CDATA 结束符 ]]>，无法嵌入 .bar");
  if (/\brequire\s*\(/.test(js)) throw new Error("esbuild 产物包含 require()，应为纯 ESM");
  return js;
}

const langOptions = () =>
  [
    `    <option value="auto" label="Auto"><locale lang="zh-Hans" label="自动" /></option>`,
    ...LANGS.map(
      (item) =>
        `    <option value="${item.code}" label="${item.en}"><locale lang="zh-Hans" label="${item.zh}" /></option>`,
    ),
  ].join("\n");

const styleOptions = () =>
  STYLES.map(
    (item) =>
      `    <option value="${item.value}" label="${item.en}"><locale lang="zh-Hans" label="${item.zh}" /></option>`,
  ).join("\n");

const DOCS_EN = `No API key, account or model to configure: Hy Translate signs in anonymously to the Tencent Hunyuan translation service on first use.

- Select text in any app and pick "Translate" (or "Look up" for a single word) on the selection bar, or use the optional global shortcut in Settings.
- Type or paste text in the panel and press Cmd/Ctrl+Enter; drop or paste an image, or capture a screen region, to translate recognized text (screenshot OCR runs locally on macOS only).
- Target language and style can be changed in Settings or in the panel; the last 20 translations stay in local history.

Text you translate is sent to the Tencent Hunyuan translation service. This is an unofficial, anonymous client of that service: availability, rate limits and results are not guaranteed, and it is not affiliated with or endorsed by Tencent. Verify important translations.`;

const DOCS_ZH = `无需填写 API Key、账号或模型：黑燕翻译首次使用时自动匿名登录腾讯混元翻译服务。

- 在任意应用中划词后，在划词栏选择「翻译」（单个单词可选「查词」），或在设置里配置全局快捷键。
- 在面板输入或粘贴文本后按 Cmd/Ctrl+Enter；拖入、粘贴图片或截屏选区可识别文字后翻译（截图 OCR 仅 macOS 本机可用）。
- 目标语言与风格可在设置或面板里切换，最近 20 条翻译保存在本地历史。

被翻译的文本会发送到腾讯混元翻译服务。本看板是该服务的非官方匿名客户端：不保证可用性、限流与翻译结果，与腾讯无隶属或授权关系。重要内容请自行核验译文。`;

// .bar 模板：根元素属性 + permissions + inputs + selection-actions + docs + script CDATA。
// 无 XML 声明，直接以 <bar> 开头；script 为构建产物，源码在 src/，请勿手改此文件。
const template = (js) => `<bar protocol-version="0"
     id="hy-translate"
     title="Hy Translate"
     version="${VERSION}"
     min-app-version="0.4.1"
     license="Apache-2.0"
     category="productivity"
     placements="menubar"
     open-mode="flyout"
     window-style="standard"
     material="transparent"
     keep-alive="true"
     description="Translate selected text, screenshots and typed text with the Tencent Hunyuan translation service. No API key or account needed."
     icon="${GLYPH_ICON}">

  <locale lang="zh-Hans" title="黑燕翻译" description="用腾讯混元翻译服务翻译划词、截图与输入的文本，无需 API Key 或账号。" />

  <permissions>
    <network origin="https://translate.hunyuan.tencent.com" />
    <network origin="https://dict.youdao.com" />
    <selection-text />
  </permissions>

  <inputs>
    <input name="targetLang" type="select" label="Target language" default="auto"
           help="Used when the panel selection is set to Auto. Auto translates into the app language, or into the opposite language when the text is already in the app language.">
      <locale lang="zh-Hans" label="目标语言" help="面板语言下拉为「自动」时生效。自动模式会译为界面语言；若原文已是界面语言，则译为对照语言。" />
${langOptions()}
    </input>
    <input name="style" type="select" label="Translation style" default="default"
           help="Optional tone for the translation; Default keeps the source tone.">
      <locale lang="zh-Hans" label="翻译风格" help="可选的译文语气；「默认」保持原文语气。" />
${styleOptions()}
    </input>
    <input name="shortcut" type="shortcut" label="Translate shortcut" default="" placeholder="CmdOrCtrl+Shift+T"
           help="Optional global shortcut: translates the selected text and opens the popover, or opens the panel when nothing is selected. Reading the selection requires the Selected text permission.">
      <locale lang="zh-Hans" label="翻译快捷键" placeholder="CmdOrCtrl+Shift+T" help="可选全局快捷键：有选区时翻译并弹出浮窗，无选区时打开面板。读取选区需要开启「读取选中文本」权限。" />
    </input>
  </inputs>

  <share-actions>
    <action id="translate-share" title="Translate with Hy Translate" types="text image" max="1">
      <locale lang="zh-Hans" title="用黑燕翻译" />
    </action>
  </share-actions>

  <selection-actions>
    <action id="translate" title="Translate" icon="ri:translate-2" min-length="1" max-length="${SELECTION_MAX}" match="any" present="popover">
      <locale lang="zh-Hans" title="翻译" />
    </action>
    <action id="word" title="Look up" icon="ri:book-open-line" min-length="1" max-length="${WORD_MAX}" match="word" present="popover">
      <locale lang="zh-Hans" title="查词" />
    </action>
  </selection-actions>

  <docs><![CDATA[${DOCS_EN}]]><locale lang="zh-Hans"><![CDATA[${DOCS_ZH}]]></locale></docs>

  <script apis="${APIS.join(" ")}"><![CDATA[
${js}
  ]]></script>
</bar>
`;

function extractScript(src) {
  const m = src.match(/<script[^>]*><!\[CDATA\[([\s\S]*?)\]\]><\/script>/);
  if (!m) throw new Error("script CDATA not found");
  return m[1];
}

function validate(path) {
  const src = readFileSync(path, "utf8");
  // XML 良构的最低限度结构断言（不引入解析器依赖）。
  if (!/^\s*<bar\b/.test(src)) throw new Error("bar 根元素开头异常");
  if (!src.trimEnd().endsWith("</bar>")) throw new Error("bar 根元素未闭合");
  const opens = (src.match(/<bar\b/g) || []).length;
  const closes = (src.match(/<\/bar>/g) || []).length;
  if (opens !== 1 || closes !== 1) throw new Error("bar 根元素数量异常");
  const cdataOpens = (src.match(/<!\[CDATA\[/g) || []).length;
  const cdataCloses = (src.match(/\]\]>/g) || []).length;
  if (cdataOpens !== cdataCloses) throw new Error("CDATA 定界符数量不配对");
  const js = extractScript(src);
  const dir = mkdtempSync(join(tmpdir(), "bar-check-"));
  const file = join(dir, "script.mjs");
  writeFileSync(file, js);
  execFileSync(process.execPath, ["--check", file], { stdio: "pipe" });
  return js;
}

// apis 与调用点审计：按 src/ 调用点推导所需 apis，与 <script apis> 声明取差集。
// 缺声明 → 失败并打印位置；声明未用 → 仅提示（不失败）。
// 只登记本项目真正用到的根；新增宿主能力时必须在这里或 METRIX_API_BY_ROOT 里登记，否则构建失败。
const METRIX_CORE = new Set([
  "invalidate",
  "caniuse",
  "log",
  "platform",
  "panel",
  "selectionPopover",
  "settings",
  "files",
]);
const METRIX_API_BY_ROOT = {
  audio: "audio",
  openURL: "shell",
  registerShortcut: "shortcut",
  unregisterShortcut: "shortcut",
  ocr: "ocr",
};
// $metrix.system("<prefix>.…") 按命令前缀定能力；null 表示只需 <permissions>、无需 apis 声明。
const SYSTEM_API_BY_PREFIX = {
  desktop: "desktop-capture",
  selection: null,
};
const SYSTEM_LITERAL = /\$metrix\.system\(\s*(["'`])([^"'`]*)\1/;
const WEB_API_CALLS = [
  { api: "clipboard", what: "navigator.clipboard", pattern: /\bnavigator\.clipboard\b/ },
  { api: "crypto", what: "crypto.randomUUID / getRandomValues / subtle", pattern: /\bcrypto\s*\.\s*(randomUUID|getRandomValues|subtle)\b/ },
  { api: "localStorage", what: "localStorage", pattern: /\b(?:globalThis\.)?localStorage\b/ },
];

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

function auditApis() {
  const files = walk("src").filter((f) => f.endsWith(".js"));
  const hits = [];
  // 零运行时依赖是实测结论（每个远程模块 = 冷启动多一次 esm.sh 请求）。
  const remote = files.filter((f) => /from\s+["']https:\/\//.test(readFileSync(f, "utf8")));
  if (remote.length) {
    console.log(`提示：引入了远程模块，冷启动会多一次 esm.sh 请求，请先实测再决定：${remote.join(", ")}`);
  }
  for (const file of files) {
    // 注释行不参与扫描（否则注释里的 localStorage / $metrix 会被当成调用点）。
    const text = readFileSync(file, "utf8")
      .split("\n")
      .map((line) => (/^\s*(\/\/|\*|\/\*)/.test(line) ? "" : line))
      .join("\n");
    // 跨行链式调用先拼平，否则单行正则拿不到 `.名字`
    const flat = text.replace(/\n\s*\./g, ".");
    const lineAt = (index) => flat.slice(0, index).split("\n").length;

    // 计算属性 / 解构别名静态判断不了，直接失败（假阴性比误报危险）
    if (/\$metrix\s*\[/.test(flat)) throw new Error(`${file} 使用了 $metrix[…] 计算属性，无法静态判断所需 apis`);
    if (/[}\]]\s*=\s*\$metrix\b/.test(flat)) throw new Error(`${file} 把 $metrix 解构/别名了，无法静态判断所需 apis`);

    for (const m of flat.matchAll(/\$metrix\s*\.\s*system\s*\(/g)) {
      const window = flat.slice(m.index, m.index + 90);
      const literal = window.match(/^\$metrix\s*\.\s*system\s*\(\s*(["'`])([A-Za-z][\w.]*)\1/);
      if (!literal) {
        throw new Error(`${file}:${lineAt(m.index)} 无法静态判断 $metrix.system(...) 需要哪个 apis，请传入 "prefix.command" 字面量`);
      }
      const command = literal[2];
      const prefix = command.split(".")[0];
      if (!(prefix in SYSTEM_API_BY_PREFIX)) {
        throw new Error(`${file}:${lineAt(m.index)} $metrix.system("${command}") 的前缀 "${prefix}" 未登记，请先在 build.mjs 的 SYSTEM_API_BY_PREFIX 里登记`);
      }
      hits.push({ api: SYSTEM_API_BY_PREFIX[prefix], file, line: lineAt(m.index), what: `$metrix.system("${command}")` });
    }

    for (const m of flat.matchAll(/\$metrix\s*((?:\.[A-Za-z_$][\w$]*)+)/g)) {
      const chain = m[1].replace(/\s+/g, "");
      const name = chain.slice(1);
      if (name === "system") continue; // 上面已按命令前缀判定
      const root = name in METRIX_API_BY_ROOT ? name : name.split(".")[0];
      if (root in METRIX_API_BY_ROOT) hits.push({ api: METRIX_API_BY_ROOT[root], file, line: lineAt(m.index), what: `$metrix.${name}` });
      else if (!METRIX_CORE.has(root)) {
        throw new Error(`${file}:${lineAt(m.index)} 未登记的 $metrix.${name}，请在 build.mjs 的 METRIX_API_BY_ROOT / METRIX_CORE 里登记它需要的 apis`);
      }
    }

    text.split("\n").forEach((line, index) => {
      for (const rule of WEB_API_CALLS) {
        if (rule.pattern.test(line)) hits.push({ api: rule.api, file, line: index + 1, what: rule.what });
      }
    });
  }

  const required = [...new Set(hits.filter((h) => h.api).map((h) => h.api))];
  const missing = required.filter((api) => !APIS.includes(api));
  if (missing.length) {
    const detail = hits
      .filter((h) => missing.includes(h.api))
      .map((h) => `  ${h.api} ← ${h.file}:${h.line}  ${h.what}`)
      .join("\n");
    throw new Error(`apis 声明缺少：${missing.join(" ")}（${OUT} 里 <script apis> 当前为 "${APIS.join(" ")}"）\n${detail}`);
  }
  const unused = APIS.filter((api) => !required.includes(api));
  if (unused.length) console.log(`提示：apis 声明未用（不失败）：${unused.join(" ")}`);
  const calls = hits.filter((h) => h.api).length;
  const noApi = hits.filter((h) => !h.api).length;
  console.log(`审计通过：apis="${APIS.join(" ")}" 覆盖 ${calls} 处需声明调用点（另有 ${noApi} 处仅需 <permissions>；扫描 ${files.length} 个源文件）`);
  for (const api of required) {
    const sites = [...new Set(hits.filter((h) => h.api === api).map((h) => `${h.file}:${h.line} ${h.what}`))];
    console.log(`  ${api} ← ${sites.join(", ")}`);
  }
}

if (process.argv.includes("--check")) {
  const current = readFileSync(OUT, "utf8");
  validate(OUT);
  auditApis();
  const fresh = await bundle();
  const expected = template(fresh);
  if (current !== expected) {
    throw new Error(`${OUT} 与 src/ 构建结果不一致，请重跑 node build.mjs`);
  }
  console.log(`check 通过：XML 良构、CDATA 语法有效、apis 声明与调用点一致、与 src/ 构建一致（${VERSION}）`);
} else {
  const js = await bundle();
  writeFileSync(OUT, template(js));
  validate(OUT);
  console.log(`构建完成：${OUT}（脚本 ${js.split("\n").length} 行，无第三方运行时依赖）`);
}
