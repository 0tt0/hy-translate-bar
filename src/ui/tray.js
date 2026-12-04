// 菜单栏 / 系统托盘：模板图标 + 失败原因 + 图片拖放。

import { state } from "../state.js";
import { onFileDrop } from "../image.js";
import { openPanel } from "../host.js";
import { tr } from "../i18n.js";
import { GLYPH_ICON } from "../icons.js";

export function trayNode() {
  return {
    icon: GLYPH_ICON,
    iconTemplate: true,
    tooltip: tr("Hy Translate"),
    error: state.error?.title ?? "",
    dropFiles: true,
    onDrop: (event) => {
      onFileDrop(event);
      void openPanel();
    },
  };
}
