// 图标：面板 / 浮窗用 Iconify 的 ri: 名称（宿主原生支持，无模块请求）；
// 托盘与根元素用同套图标的填充路径（模板图，随菜单栏深浅色反色）。
// 填充路径来自 Remix Icon 的 ri:translate（Apache-2.0），单 path + fill="currentColor"，
// 与宿主对托盘模板图标的栅格化方式一致（描边 SVG 在菜单栏 18–22 px 下会糊成一团）。

export const ICON = {
  translate: "ri:translate",
  book: "ri:book-open-line",
  copy: "ri:file-copy-line",
  check: "ri:check-line",
  retry: "ri:refresh-line",
  stop: "ri:stop-circle-line",
  close: "ri:close-line",
  pin: "ri:pushpin-line",
  pinFill: "ri:pushpin-2-fill",
  crop: "ri:crop-line",
  eraser: "ri:eraser-line",
  trash: "ri:delete-bin-line",
  warning: "ri:error-warning-line",
  clipboard: "ri:clipboard-line",
  speaker: "ri:volume-up-line",
  speakerOn: "ri:volume-mute-line",
};

const TRAY_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">' +
  '<path d="M5 15v2a2 2 0 0 0 1.85 1.994L7 19h3v2H7a4 4 0 0 1-4-4v-2zm13-5l4.4 11h-2.155l-1.201-3h-4.09l-1.199 3h-2.154L16 10zm-1 2.885L15.753 16h2.492zM8 2v2h4v7H8v3H6v-3H2V4h4V2zm9 1a4 4 0 0 1 4 4v2h-2V7a2 2 0 0 0-2-2h-3V3zM6 6H4v3h2zm4 0H8v3h2z"/>' +
  "</svg>";

export const GLYPH_ICON = `data:image/svg+xml,${encodeURIComponent(TRAY_SVG)}`;
