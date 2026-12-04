// 全局常量：上游接口、限额、本地存储键与尺寸。纯数据，不依赖宿主 API。

// ── 上游：腾讯混元 Hy 翻译（匿名） ──────────────────────────────
export const BASE = "https://translate.hunyuan.tencent.com";
export const LOGIN_PATH = "/api/login/anon";
export const TRANSLATE_PATH = "/api/v1/translate";
/** 与官方扩展一致的客户端标识；缺失会被上游以 401「X-Source is empty」拒绝。 */
export const X_SOURCE = "pc_plugin";
/** 上游单次请求的字符上限。 */
export const MAX_CHARS = 10_000;
/** 单次请求超时；宿主硬上限 60s，留出余量。 */
export const TIMEOUT_MS = 45_000;
/** token 提前续期的时间余量。 */
export const REFRESH_LEAD_MS = 60_000;

// ── 划词动作（build.mjs 生成 <selection-actions> 用） ────────────
/** 低于上游单请求上限，保证划词一次请求完成。 */
export const SELECTION_MAX = 8_000;
export const WORD_MAX = 64;

// ── 历史：localStorage，有界 ────────────────────────────────────
export const HISTORY_KEY = "hy-translate.history";
export const HISTORY_MAX = 20;
export const HISTORY_SHOWN = 6;
export const HISTORY_FIELD_MAX = 2_000;
export const HISTORY_SENSES_MAX = 3;

// ── UI 时序与尺寸 ──────────────────────────────────────────────
/** 流式输出期间合并重绘的间隔。 */
export const FLUSH_MS = 50;
/** 复制成功后的图标反馈时长。 */
export const COPY_FLASH_MS = 1_500;
/** 输入区右侧操作槽的固定宽度：提交按钮与停止按钮等宽，切换时不推挤左侧。 */
export const ACTION_WIDTH = 136;
export const PANEL = { width: 440, height: 520, maxWidth: 560 };
export const POPOVER = { width: 440, height: 340 };

// ── 发音：有道词典的公开 mp3 接口（需在 <permissions> 里声明域名） ──
export const TTS_ORIGIN = "https://dict.youdao.com";
export const TTS_PATH = "/dictvoice";
/** 单次发音的最大字符数。 */
export const TTS_MAX = 64;

// ── 图片：本机 OCR ─────────────────────────────────────────────
export const MAX_IMAGE_BYTES = 8 << 20;
export const FILE_CHUNK = 1 << 20;
/** OCR 候选语言，按界面语言排序后逐个探测。 */
export const OCR_LANGS = ["zh-Hans", "zh-Hant", "en-US", "ja-JP", "ko-KR"];
