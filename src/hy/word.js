// 查词信封 → 结构化词条（纯函数）。
// 上游是流式 JSON 片段，而且实测偶尔输出非法 JSON（音标值缺引号，如 "text":ˌserənˈdɪpɪti），
// 所以这里既能容忍裸值，也能在流式过程中解析出「已经完成的字段」。

const MAX_SENSES = 6;

/** 给裸标量补引号：`"key":裸值` → `"key":"裸值"`（数字 / true / false / null 不动）。 */
function repair(text) {
  return text.replace(/("(?:[^"\\]|\\.)*")\s*:\s*([^"{\[\s,}][^,}]*?)\s*(?=[,}])/g, (whole, key, raw) => {
    const value = raw.trim();
    if (/^(?:true|false|null|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)$/.test(value)) return whole;
    return `${key}:"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
  });
}

/** 取一个「已闭合」的字符串字段值；未闭合返回空串。 */
function closedString(source, key) {
  const at = source.indexOf(`"${key}":`);
  if (at < 0) return "";
  let i = at + key.length + 3;
  while (source[i] === " " || source[i] === "\t" || source[i] === "\n") i += 1;
  if (source[i] !== '"') return "";
  i += 1;
  let out = "";
  while (i < source.length) {
    const ch = source[i];
    if (ch === "\\") {
      out += source[i + 1] ?? "";
      i += 2;
      continue;
    }
    if (ch === '"') return out;
    out += ch;
    i += 1;
  }
  return ""; // 字符串还没闭合
}

/** 收集 senses 里已经闭合的对象（跳过字符串里的括号）。 */
function closedSenses(source) {
  const at = source.indexOf('"senses":');
  if (at < 0) return [];
  const start = source.indexOf("[", at);
  if (start < 0) return [];

  const found = [];
  let depth = 0;
  let opened = -1;
  let inString = false;
  let escaped = false;

  for (let i = start + 1; i < source.length; i += 1) {
    const ch = source[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === "\\") {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (ch === "{") {
      if (depth === 0) opened = i;
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
      if (depth === 0 && opened >= 0) {
        found.push(source.slice(opened, i + 1));
        opened = -1;
      }
    } else if (ch === "]" && depth === 0) {
      break;
    }
  }
  return found;
}

const isSense = (value) => !!value && typeof value === "object";

function toSense(raw) {
  const sense = typeof raw === "string" ? safeParse(raw) : raw;
  if (!isSense(sense)) return null;
  return {
    pos: String(sense?.pos?.label || sense?.pos?.code || ""),
    definition: String(sense?.definition ?? ""),
    contextMatch: sense?.is_context_match === true,
    exampleSource: String(sense?.example?.source_text ?? ""),
    exampleTarget: String(sense?.example?.translated_text ?? ""),
  };
}

function safeParse(text) {
  try {
    return JSON.parse(text);
  } catch {
    try {
      return JSON.parse(repair(text));
    } catch {
      return null;
    }
  }
}

/** 收尾：只保留有释义的义项，并限制数量。传入的义项必须已经过 toSense。 */
const polish = (word) => {
  if (!word) return null;
  return {
    text: word.text,
    pronunciation: word.pronunciation ?? "",
    senses: (word.senses ?? []).filter((sense) => sense?.definition).slice(0, MAX_SENSES),
  };
};

/**
 * 渐进解析：只返回已经确定的字段，供流式渲染用。
 * 还没读到 translated_text 时返回 null（调用方继续显示「查词中」）。
 */
export function parseWordPartial(text) {
  const source = String(text ?? "");
  if (!source.startsWith("{")) return null;
  const translated = closedString(source, "translated_text");
  if (!translated) return null;

  return {
    text: translated,
    pronunciation: ipaOf(source),
    senses: closedSenses(source)
      .map(toSense)
      .filter((sense) => sense?.definition)
      .slice(0, MAX_SENSES),
  };
}

/** pronunciation 是嵌套对象，只在它自己的片段里找 text；兼容上游偶尔不写引号的裸值。 */
function ipaOf(source) {
  const at = source.indexOf('"pronunciation"');
  if (at < 0) return "";
  const chunk = source.slice(at);
  const quoted = closedString(chunk, "text");
  if (quoted) return quoted;
  const bare = chunk.match(/"text":\s*([^",}]+)\s*[},]/);
  return bare ? bare[1].trim() : "";
}

/** 完整解析；不是词条信封时返回 null。 */
export function parseWord(text) {
  const raw = String(text ?? "");
  if (!raw.trim().startsWith("{")) return null;
  const data = safeParse(raw);
  if (!isSense(data)) return null;
  const translated = data?.translated_text;
  if (typeof translated !== "string" || !translated.trim()) return null;

  const pronunciation = data?.pronunciation?.text;
  return polish({
    text: translated,
    pronunciation: typeof pronunciation === "string" ? pronunciation : "",
    senses: Array.isArray(data.senses) ? data.senses.map(toSense).filter(Boolean) : [],
  });
}
