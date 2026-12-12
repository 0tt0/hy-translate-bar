// 图片 → 本机 OCR → 翻译：截屏选区、拖放、剪贴板粘贴。

import { probeCapabilities } from "./capabilities.js";
import { MAX_IMAGE_BYTES, FILE_CHUNK } from "./constants.js";
import { SCENES } from "./langs.js";
import { state, repaint, resetResult, setFailure, clearFailure } from "./state.js";
import { beginRun, isCurrent, translate } from "./translate.js";
import { failure, reason } from "./errors.js";
import { log } from "./host.js";
import { tr } from "./i18n.js";

let capturing = false;

/**
 * 截屏失败是否属于权限问题（macOS 屏幕录制）。
 * 宿主文案不固定，所以覆盖几类常见措辞；命中时错误态会给出「打开系统设置」按钮。
 */
export function isPermissionError(err) {
  return /screen.?record|not authoriz|permission|denied|tcc/i.test(String(err?.message ?? err ?? ""));
}

/**
 * 取景被取消（Esc、面板失焦、宿主上下文被回收）。
 * 宿主文档说取消返回 `null`，但实测也会抛 `context canceled` —— 两者都不是失败，不该报错。
 */
export function isCanceled(err) {
  return /cancel/i.test(String(err?.message ?? err ?? ""));
}

function bytesOf(data) {
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  return new Uint8Array(0);
}

function concat(chunks) {
  const out = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0));
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

/** 从 uri-list / file-list 文本里取本地路径。 */
function parsePaths(input) {
  const text = typeof input === "string" ? input : new TextDecoder().decode(bytesOf(input));
  const paths = [];
  for (const line of text.split(/\r?\n/)) {
    const raw = line.trim();
    if (!raw || raw.startsWith("#")) continue;
    let path = raw;
    if (/^file:\/\//i.test(raw)) {
      const stripped = raw.slice(7);
      try {
        path = decodeURIComponent(stripped);
      } catch {
        path = stripped;
      }
    } else if (!raw.startsWith("/") && !/^[a-z]:[\\/]/i.test(raw)) {
      continue;
    }
    if ($metrix.platform === "windows") path = path.replace(/^\/(?=[a-z]:)/i, "").replaceAll("/", "\\");
    paths.push(path);
  }
  return paths;
}

async function readFile(path) {
  const info = await $metrix.files.stat(path);
  if (info?.type !== "file") throw new Error(tr("Couldn’t read that image."));
  if (info.size > MAX_IMAGE_BYTES) throw new Error(tr("Images must be under 8 MiB."));
  const chunks = [];
  for (let offset = 0; offset < info.size; ) {
    const chunk = await $metrix.files.read(path, {
      offset,
      length: Math.min(FILE_CHUNK, info.size - offset),
    });
    if (!chunk?.length) break;
    chunks.push(chunk);
    offset += chunk.length;
  }
  return concat(chunks);
}

function fail(token, kind, options) {
  if (isCurrent(token)) setFailure(failure(kind, options));
}

/** 排队处理一张图片：识别与流式请求都超出原生输入钩子预算，放到下一轮事件循环。 */
function queue(token, label, load) {
  resetResult({ sourceApp: label, scene: SCENES.selection });
  state.status = "recognizing";
  repaint();
  setTimeout(async () => {
    if (!isCurrent(token)) return;
    try {
      const bytes = await load();
      if (isCurrent(token)) await recognize(token, bytes);
    } catch (err) {
      fail(token, "image", { detail: reason(err) });
    }
  }, 0);
}

export async function translateSharedImage(item, sourceApp) {
  const token = beginRun();
  resetResult({ sourceApp, scene: SCENES.selection });
  state.status = "recognizing";
  repaint();
  if (item.size > MAX_IMAGE_BYTES) {
    return fail(token, "image", { title: tr("Image too large"), detail: tr("Images must be under 8 MiB.") });
  }
  try {
    const [bytes] = await Promise.all([item.read(), probeCapabilities()]);
    if (isCurrent(token)) await recognize(token, bytes);
  } catch (err) {
    fail(token, "image", { detail: reason(err) });
  }
}

async function recognize(token, bytes) {
  if (!bytes?.byteLength) return fail(token, "image", { title: tr("Couldn’t read that image.") });
  if (bytes.byteLength > MAX_IMAGE_BYTES) {
    return fail(token, "image", { title: tr("Image too large"), detail: tr("Images must be under 8 MiB.") });
  }
  if (!state.support.ocr) {
    return fail(token, "unsupported", { detail: tr("Screenshot OCR is only available on macOS.") });
  }
  const languages = state.support.ocrLanguages;
  const result = await $metrix.ocr.recognize(bytes, languages.length ? { languages } : undefined);
  if (!isCurrent(token)) return;

  const text = String(result?.text ?? "").trim();
  if (!text) return fail(token, "image", { title: tr("No text found in the image.") });

  state.draft = text;
  return translate({ text, scene: SCENES.selection, sourceApp: state.sourceApp });
}

/** 截屏选区。desktop.captureRegion 必须是本次点击的第一个 await。 */
export async function captureScreen() {
  if (capturing) return;
  capturing = true;
  const token = beginRun();
  clearFailure(); // 新动作开始：上一次的失败态不该继续挂着
  let png;
  try {
    png = await $metrix.system("desktop.captureRegion");
  } catch (err) {
    if (isCanceled(err)) return; // 取消取景：保持原状，不报错
    fail(token, isPermissionError(err) ? "screen-permission" : "capture", { detail: reason(err) });
    return;
  } finally {
    capturing = false;
  }
  if (png?.byteLength) queue(token, tr("Screenshot"), async () => bytesOf(png));
}

/** 富传输拖放：优先直接拿 image/png 字节，否则退回文件路径。 */
export function onTransferDrop(event) {
  state.dropHover = false;
  if (event?.failed || !event.items?.length) return repaint();

  const token = beginRun();
  for (const reps of event.items) {
    const png = reps?.find?.((rep) => rep?.type === "image/png" && rep.data?.byteLength > 0);
    if (png) return queue(token, tr("Dropped image"), async () => bytesOf(png.data));
    for (const rep of reps ?? []) {
      if (rep?.type !== "text/uri-list" && rep?.type !== "application/x-mygo-file-list") continue;
      const paths = parsePaths(rep.data);
      if (paths.length) return queue(token, tr("Dropped image"), () => readFile(paths[0]));
    }
  }
  fail(token, "image", { title: tr("Couldn’t read that image.") });
}

export function onFileDrop(event) {
  state.dropHover = false;
  const path = event?.kind === "files" ? event.paths?.[0] : "";
  if (!path) return repaint();
  queue(beginRun(), tr("Dropped image"), () => readFile(path));
}

export async function onPaste() {
  if (!navigator.clipboard?.paste) return;
  let items;
  try {
    // 必须在原生激活内同步发起，所以这里不加任何前置 await。
    items = await navigator.clipboard.paste();
  } catch (err) {
    return log("hy-translate paste failed:", String(err));
  }
  for (const item of items ?? []) {
    if (item?.type?.startsWith("image/") && item.data?.byteLength) {
      return queue(beginRun(), tr("Pasted image"), async () => bytesOf(item.data));
    }
    if (item?.type === "text/uri-list") {
      const paths = parsePaths(item.data);
      if (paths.length) return queue(beginRun(), tr("Pasted image"), () => readFile(paths[0]));
    }
  }
}
