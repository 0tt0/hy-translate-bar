// 语言、风格与场景：纯数据 + 纯函数，不依赖宿主 API。

/** 上游接受的 38 个语言码（zh-TR 为繁体中文）。 */
export const LANGS = [
  { code: "zh", zh: "简体中文", en: "Chinese (Simplified)" },
  { code: "zh-TR", zh: "繁体中文", en: "Chinese (Traditional)" },
  { code: "yue", zh: "粤语", en: "Cantonese" },
  { code: "en", zh: "英语", en: "English" },
  { code: "ja", zh: "日语", en: "Japanese" },
  { code: "ko", zh: "韩语", en: "Korean" },
  { code: "fr", zh: "法语", en: "French" },
  { code: "de", zh: "德语", en: "German" },
  { code: "es", zh: "西班牙语", en: "Spanish" },
  { code: "pt", zh: "葡萄牙语", en: "Portuguese" },
  { code: "ru", zh: "俄语", en: "Russian" },
  { code: "ar", zh: "阿拉伯语", en: "Arabic" },
  { code: "it", zh: "意大利语", en: "Italian" },
  { code: "th", zh: "泰语", en: "Thai" },
  { code: "tr", zh: "土耳其语", en: "Turkish" },
  { code: "vi", zh: "越南语", en: "Vietnamese" },
  { code: "ms", zh: "马来语", en: "Malay" },
  { code: "id", zh: "印尼语", en: "Indonesian" },
  { code: "fil", zh: "菲律宾语", en: "Filipino" },
  { code: "hi", zh: "印地语", en: "Hindi" },
  { code: "pl", zh: "波兰语", en: "Polish" },
  { code: "cs", zh: "捷克语", en: "Czech" },
  { code: "nl", zh: "荷兰语", en: "Dutch" },
  { code: "km", zh: "高棉语", en: "Khmer" },
  { code: "my", zh: "缅甸语", en: "Burmese" },
  { code: "fa", zh: "波斯语", en: "Persian" },
  { code: "gu", zh: "古吉拉特语", en: "Gujarati" },
  { code: "ur", zh: "乌尔都语", en: "Urdu" },
  { code: "te", zh: "泰卢固语", en: "Telugu" },
  { code: "mr", zh: "马拉地语", en: "Marathi" },
  { code: "he", zh: "希伯来语", en: "Hebrew" },
  { code: "bn", zh: "孟加拉语", en: "Bengali" },
  { code: "ta", zh: "泰米尔语", en: "Tamil" },
  { code: "uk", zh: "乌克兰语", en: "Ukrainian" },
  { code: "bo", zh: "藏语", en: "Tibetan" },
  { code: "kk", zh: "哈萨克语", en: "Kazakh" },
  { code: "mn", zh: "蒙古语", en: "Mongolian" },
  { code: "ug", zh: "维吾尔语", en: "Uyghur" },
];

const LANG_CODES = new Set(LANGS.map((item) => item.code));

/** 基础码推不出来的别名（zh-HK 的基础码是 zh，但应归繁体；in / tl 是历史代码）。 */
const ALIASES = {
  "zh-tw": "zh-TR",
  "zh-hant": "zh-TR",
  "zh-hk": "zh-TR",
  in: "id",
  tl: "fil",
};

/** 翻译风格：value 是界面值；上游码见 STYLE_CODES（default 不传，novel 直通）。 */
export const STYLES = [
  { value: "default", zh: "默认", en: "Default" },
  { value: "academic", zh: "学术论文", en: "Academic" },
  { value: "casual", zh: "口语", en: "Casual" },
  { value: "science", zh: "科普", en: "Popular science" },
  { value: "business", zh: "商务", en: "Business" },
  { value: "news", zh: "新闻", en: "News" },
  { value: "promo", zh: "营销文案", en: "Promotional" },
  { value: "novel", zh: "小说", en: "Novel" },
  { value: "legal", zh: "法律合同", en: "Legal" },
];

export const STYLE_CODES = {
  academic: "academic_paper",
  casual: "daily_spoken",
  science: "popular_science",
  business: "business_formal",
  news: "news_report",
  promo: "promotion_copy",
  legal: "legal_contract",
};

/** 上游场景：面板手动输入 / 划词（快捷键、OCR 同）/ 查词。 */
export const SCENES = {
  auto: "web_auto",
  selection: "web_selection",
  word: "web_selection_word",
};

/** 归一化语言码：接受上游码、常见别名与 BCP 47 基础码；auto 原样返回。 */
export function normalizeLang(code) {
  const raw = String(code ?? "").trim();
  if (!raw || raw.toLowerCase() === "auto") return "auto";
  if (LANG_CODES.has(raw)) return raw;
  const lower = raw.toLowerCase();
  if (ALIASES[lower]) return ALIASES[lower];
  if (LANG_CODES.has(lower)) return lower;
  const base = lower.split("-")[0];
  return LANG_CODES.has(base) ? base : (ALIASES[base] ?? raw);
}

export function isStyle(value) {
  return STYLES.some((item) => item.value === value);
}

/** 语言码的本地化名称；未知语言码返回空串，交给调用方回退。 */
export function langLabel(code, zh) {
  const item = LANGS.find((entry) => entry.code === code);
  return item ? (zh ? item.zh : item.en) : "";
}

/** 界面语言（zh-Hans / zh-Hant / ja / ko / en）映射到翻译目标语言。 */
function uiBaseLang(uiLocale) {
  switch (uiLocale) {
    case "zh-Hans":
      return "zh";
    case "zh-Hant":
      return "zh-TR";
    case "ja":
      return "ja";
    case "ko":
      return "ko";
    default:
      return "en";
  }
}

const CJK = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/g;
const LATIN = /[A-Za-z\u00c0-\u024f]/g;

function scriptRatio(text) {
  const sample = String(text ?? "").slice(0, 2000);
  const cjk = (sample.match(CJK) || []).length;
  const latin = (sample.match(LATIN) || []).length;
  const total = cjk + latin;
  return total ? { cjk: cjk / total, latin: latin / total } : { cjk: 0, latin: 0 };
}

/**
 * 「自动」目标语言：默认译为界面语言；原文已经是界面语言时，译为对照语言
 * （中日韩 → 英文，英文 → 中文）。
 */
export function pickAutoTarget(text, uiLocale) {
  const base = uiBaseLang(uiLocale);
  const ratio = scriptRatio(text);
  const alreadyBase = base === "en" ? ratio.latin >= 0.7 : ratio.cjk >= 0.3;
  if (!alreadyBase) return base;
  return base === "en" ? "zh" : "en";
}

/** 上游 detected_language 可能是字符串或 { code, label }。 */
export function detectedInfo(value) {
  if (typeof value === "string") return { code: value, label: "" };
  if (value && typeof value === "object") {
    return {
      code: typeof value.code === "string" ? value.code : "",
      label: typeof value.label === "string" ? value.label : "",
    };
  }
  return { code: "", label: "" };
}
