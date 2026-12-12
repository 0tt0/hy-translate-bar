// 界面文案：键名即英文原文，缺失即回退到键名。
// 语言在 Worker 创建时确定（跟随宿主显示语言），切换系统语言后需重载看板。

const STRINGS = {
  "zh-Hans": {
    "Hy Translate": "黑燕翻译",
    "Translate": "翻译",
    "Default style": "默认风格",

    "Type or paste text to translate…": "输入或粘贴要翻译的内容…",
    "Translating…": "正在翻译…",
    "Recognizing…": "正在识别文字…",
    "Looking up…": "正在查词…",
    "Stopped": "已停止",

    "Source": "原文",
    "Show source": "展开原文",
    "Hide source": "收起原文",
    "Truncated": "已截断",

    "Recent": "最近翻译",
    "Back": "返回",
    "Translation": "译文",
    "Translate to {lang}": "翻译为{lang}",
    "Auto target": "自动选择语言",
    "Clear history": "清空历史",
    "Clear 1 history item?": "清空 1 条历史记录？",
    "Clear {n} history items?": "清空 {n} 条历史记录？",
    "Recent translations will be removed. This can’t be undone.": "最近的翻译记录会被删除，且无法恢复。",
    "Clear": "清空",
    "Cancel": "取消",

    "Copy": "复制",
    "Copied": "已复制",
    "Retry": "重试",
    "Dismiss": "知道了",
    "Stop": "停止",
    "Pin": "固定",
    "Unpin": "取消固定",
    "Close": "关闭",
    "Screenshot OCR": "截图 OCR",
    "Paste image": "粘贴图片",
    "Clear input": "清空输入",
    "Drop to OCR and translate": "松手识别文字并翻译",

    "Nothing to translate yet": "还没有可翻译的内容",
    "Type, paste, select text anywhere, or drop an image.": "输入、粘贴、在任意位置划词，或拖入图片。",

    "Translation failed": "翻译失败",
    "Request failed. Please retry.": "请求失败，请重试。",
    "Anonymous sign-in failed.": "匿名登录失败。",
    "Sign-in expired": "登录已失效",
    "Your session expired. Retry to sign in again.": "登录已失效，重试会自动重新登录。",
    "Content was blocked": "内容被服务端拦截",
    "Too many requests. Try again later.": "请求过于频繁，请稍后重试。",
    "Couldn’t capture screen": "无法截屏",
    "Screen recording access is off": "未开启屏幕录制权限",
    "Open Settings": "打开系统设置",
    "Couldn’t recognize text": "无法识别文字",
    "Screenshot OCR is only available on macOS.": "截图 OCR 仅在 macOS 上可用。",
    "Couldn’t read that image.": "无法读取这张图片。",
    "Image too large": "图片过大",
    "Images must be under 8 MiB.": "图片需小于 8 MiB。",
    "No text found in the image.": "图片里没有识别到文字。",
    "Couldn’t copy to clipboard.": "无法复制到剪贴板。",
    "Shortcut unavailable: {err}": "快捷键不可用：{err}",

    "Detected {lang}": "检测到 {lang}",
    "{n} chars": "{n} 字符",
    "Segment {n}/{m}": "第 {n}/{m} 段",

    "Play pronunciation": "朗读",
    "Stop pronunciation": "停止朗读",
    "Pronunciation": "音标",
    "Matches context": "符合语境",

    "Screenshot": "截图",
    "Dropped image": "拖入的图片",
    "Pasted image": "粘贴的图片",
  },
};

/** 细粒度界面语言：用于决定「自动」目标语言。 */
function detectLocale() {
  const tags = typeof navigator !== "undefined" ? navigator.languages || [navigator.language] : [];
  for (const tag of tags.filter(Boolean)) {
    const lower = String(tag).toLowerCase();
    if (/^zh-(hant|tw|hk|mo)/.test(lower)) return "zh-Hant";
    if (lower.startsWith("zh")) return "zh-Hans";
    for (const code of ["ja", "ko", "en"]) {
      if (lower.startsWith(code)) return code;
    }
  }
  return "en";
}

export const UI_LOCALE = detectLocale();
/** 文案字典键：所有 zh* 用简体中文，其余用英文。 */
export const UI_LANG = UI_LOCALE.startsWith("zh") ? "zh-Hans" : "en";
/** 界面是否为中文（用于语言 / 风格名称的选择）。 */
export const ZH = UI_LANG === "zh-Hans";

const MESSAGES = STRINGS[UI_LANG] || {};

export const tr = (key) => MESSAGES[key] ?? key;

export const fill = (key, vars) =>
  tr(key).replace(/\{(\w+)\}/g, (_, name) => (vars && vars[name] != null ? String(vars[name]) : ""));
