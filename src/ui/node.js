// 原生节点与原子件：节点构造、图标按钮、Spinner 槽、Toast、占位块。

import { ICON } from "../icons.js";
import { state, repaint } from "../state.js";

/**
 * 面板 / 浮窗根节点的表面样式。根元素用 material="transparent" 去掉了宿主的外层阴影、
 * 填充与边框，所以背景、边框与圆角由这里自绘（刻意不加阴影）。
 */
export const SURFACE = "bg-background border border-border rounded-[14px]";

/** 构造原生节点；children 里的 null / undefined / false 会被丢弃。 */
export const h = (type, props, ...children) => ({
  type,
  props: props || {},
  children: children.flat().filter((child) => child != null && child !== false),
});

export const icon = (name, size = 16, color = "textMuted") =>
  h("Icon", {
    name,
    width: size,
    height: size,
    fontSize: size,
    ...(color ? { textColor: color } : {}),
    shrink: 0,
  });

export const brandIcon = () =>
  h(
    "Box",
    { tw: "size-7 rounded-lg bg-[#DB3945] items-center justify-center shrink-0" },
    icon(ICON.translate, 18, "white"),
  );

/** 28×28 的图标按钮。 */
export function iconButton(
  key,
  name,
  label,
  onClick,
  { active = false, disabled = false, color = "", shortcut = "" } = {},
) {
  const baseColor = color || (active ? "text" : "textMuted");
  const hoverColor = color || "text";
  return h(
    "ButtonBase",
    {
      key,
      label,
      tooltip: shortcut ? `${label} (${shortcut})` : label,
      width: 28,
      height: 28,
      radius: 8,
      alignItems: "center",
      justify: "center",
      shrink: 0,
      textColor: baseColor,
      ...(active ? { background: "surfaceHover" } : {}),
      ...(disabled
        ? { disabled: true, opacity: 0.35 }
        : {
            cursor: "pointer",
            hover: { background: "surfaceHover", textColor: hoverColor },
            pressed: { background: "surfacePressed", textColor: hoverColor },
            onClick,
          }),
    },
    icon(name, 16, null),
  );
}

/** Toast（面板与浮窗读同一份 state.toast，同一时刻只有一个可见）。 */
export function toast() {
  const shown = state.toast;
  if (!shown) return null;
  return h("Toast", {
    key: `toast-${shown.seq}`,
    open: true,
    title: shown.title,
    ...(shown.type ? { type: shown.type } : {}),
    onClose: () => {
      if (state.toast?.seq === shown.seq) {
        state.toast = null;
        repaint();
      }
    },
  });
}

/** 空态 / 错误态的统一占位。 */
export function placeholder(
  name,
  title,
  detail,
  { danger = false, tooltip = "", action = null, compact = false } = {},
) {
  const tip = tooltip ? { tooltip } : {};
  return h(
    "Column",
    { tw: `w-full items-center justify-center ${compact ? "py-5 px-3" : "py-8 px-4"} gap-2` },
    danger
      ? icon(name, 24, "danger")
      : h(
          "Box",
          {
            width: 48,
            height: 48,
            radius: 24,
            background: "surfaceHover",
            alignItems: "center",
            justify: "center",
            shrink: 0,
          },
          icon(name, 24, "textMuted"),
        ),
    h("Text", {
      text: title,
      tw: "text-[14px] font-semibold text-text text-center",
      wrap: true,
      ...tip,
    }),
    detail
      ? h("Text", {
          text: detail,
          tw: "text-[12px] text-textMuted text-center leading-relaxed",
          wrap: true,
          maxLines: 3,
          ...tip,
        })
      : null,
    action,
  );
}
