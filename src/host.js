// 宿主调用的薄封装：能力探测 + 静默失败，把 try/catch 集中在一处。

/** 能力探测；未声明 / 不支持 / 参数不合法一律 false。 */
export async function can(name, options) {
  try {
    return options === undefined ? await $metrix.caniuse(name) : await $metrix.caniuse(name, options);
  } catch {
    return false;
  }
}

/** 同步调用，异常视为「没做成」。 */
export function quiet(fn) {
  try {
    return fn();
  } catch {
    return undefined;
  }
}

/** 异步调用，异常视为「没做成」。 */
export async function quietAsync(fn) {
  try {
    return await fn();
  } catch {
    return undefined;
  }
}

export const log = (...args) => quiet(() => $metrix.log(...args));

export async function copyText(text) {
  if (!(await can("clipboard"))) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export async function openURL(url) {
  if (typeof url !== "string" || !/^https?:\/\//i.test(url)) return;
  if (await can("openURL")) await quietAsync(() => $metrix.openURL(url));
}

export const openSettings = (section) => quiet(() => $metrix.settings.open({ section })?.catch?.(() => {}));

export const openScreenRecording = () =>
  quiet(() => $metrix.settings.openSystemPermission("screen-recording")?.catch?.(() => {}));

/** 读当前选区；无权限或失败返回 null。 */
export async function readSelection() {
  if (!(await can("selection.text"))) return null;
  return quietAsync(() => $metrix.system("selection.text"));
}

export async function openPopover(anchor) {
  if (!(await can("selectionPopover.open"))) return null;
  return quietAsync(() => $metrix.selectionPopover.open(anchor ? { anchor } : {}));
}

export async function setPinned(pinned) {
  if (!(await can("selectionPopover.setPinned"))) return null;
  return quietAsync(() => $metrix.selectionPopover.setPinned(pinned));
}

export async function closePopover() {
  if (await can("selectionPopover.close")) await quietAsync(() => $metrix.selectionPopover.close());
}

export async function openPanel() {
  if (await can("panel.open")) await quietAsync(() => $metrix.panel.open());
}
