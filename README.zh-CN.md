# 黑燕翻译 Hy Translate Bar

[English](README.md) · **简体中文**

菜单栏里的翻译，开箱即用，不用配任何东西。

黑燕翻译是 [Metrix.Bar](https://metrix.bar) 的菜单栏看板，用腾讯混元翻译服务翻译划词选中的文本、截图和输入的文字——不用 API Key，不用账号，也不用选模型。

<img src="docs/screenshot.webp" width="520" alt="面板：目标语言与风格、输入框、流式结果与最近历史">

## 安装

需要 **Metrix.Bar 0.4.1 或更新版本**。打开下面的链接，再打开下载到的文件即可——Metrix.Bar 能直接导入 `.bar` 看板。

- [`hy-translate.bar`](https://cdn.jsdelivr.net/gh/0tt0/hy-translate-bar@v0.1.1/hy-translate.bar)

或者把下面这串粘到浏览器地址栏，直接从 CDN 导入：

```text
metrixbar://install?url=https%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2F0tt0%2Fhy-translate-bar%40v0.1.1%2Fhy-translate.bar&sha256=05200d558cdaadba1a0efe61613a450ca7351d2aad3f153b9f283a959c7b3781
```

GitHub 会过滤掉 Markdown 里的自定义 scheme，所以这行是待复制的文本而不是可点的链接。也可以把仓库里的 `hy-translate.bar` 直接拖到 Metrix.Bar 上。

不用登录，也没有任何配置项。第一次使用时，看板会自己去翻译服务匿名登录。

## 能做什么

**不打开面板也能翻译**
- 在任意 App 里选中文本，点选栏上的**翻译**（单个词是**查词**）。结果出现在选区旁的浮窗里，可以固定、复制、重试、停止。
- 可以设一个全局快捷键：有选中内容时翻译并弹出浮窗，没有选中内容时打开面板。

**面板里输入、粘贴、拖入**
- 按 `Cmd/Ctrl+Enter` 翻译，译文会逐步显示在原文下方。将鼠标悬停在翻译方向上可查看耗时。
- 把图片拖到面板（或菜单栏图标）上、粘贴图片，或者截图框选一块区域——识别出文字后翻译。

**查词**——音标（点喇叭听发音）、词性、释义、符合语境的义项与双语例句，随答案流式填充。

**按你的习惯翻**——38 种语言加「自动」，9 种风格：默认、学术、口语、科普、商务、新闻、营销、小说、法律。

**最近翻译**——点面板左下角的「最近翻译」查看最近 20 条记录。选一条可恢复原文、译文、语言和风格，按 `Esc` 可回到草稿。清空记录前会提示确认。

**跟随宿主**——明暗主题跟随 Metrix.Bar，面板是扁平表面、没有外层阴影。

<img src="docs/screenshot-word.webp" width="520" alt="查词：音标、释义与双语例句">

<img src="docs/screenshot-popover.webp" width="520" alt="选区旁的划词浮窗">

## 怎么用

面板里：`Cmd/Ctrl+Enter` 翻译，`Cmd/Ctrl+R` 重试，`Cmd/Ctrl+C` 复制结果，`Esc` 清空输入。

目标语言和风格在面板里或 Metrix.Bar 设置里都能改。面板里的选择在本次会话内优先。

全局快捷键在 Metrix.Bar 设置里设。要让它读取当前选区，还需要打开「选中文本」隐私开关。

## 隐私

- **服务是匿名的。** 看板自己完成登录，会话**只存在内存里**；重启 App 或重载看板会重新登录一次。
- **你的文本只去一个地方。** 翻译内容发送给腾讯混元翻译服务，除此之外不收集任何数据，没有埋点也没有遥测。
- **发音是唯一的例外。** 点喇叭时，只会把这一个词发到公开的[有道](https://dict.youdao.com)词典音频接口取 MP3。
- **截图 OCR 在本机完成**（macOS 的 Vision）。图片不会上传，只上传识别出的文字。

## 注意事项

- 一次请求最多 **10,000 字符**；更长的文本会按空行分段、按顺序翻译。划词动作最多 **8,000 字符**。
- 截图 OCR 仅支持 **macOS**。Linux Wayland 上划词动作不可用——这是宿主限制，不是设置问题。
- 界面语言跟随 Metrix.Bar 的显示语言（`zh*` 为中文，其余为英文）。语言在启动时确定，切换后需要重载看板。
- 这是腾讯混元翻译服务的**非官方**客户端。可用性、限流和翻译质量都由该服务决定，本项目与腾讯无关，也未获其背书。重要译文请自行核对。
- 请求失败时面板会说明原因并给出「重试」；如果是会话过期，会自动重新登录并再试一次。

## 来源与许可

- 上游契约（匿名登录、请求头、场景、风格、SSE 结构）来自 [cdredfox/magpie-hy-translate](https://github.com/cdredfox/magpie-hy-translate)（MIT）。本看板是独立实现，没有复制代码。
- 图标来自 [Remix Icon](https://remixicon.com)（经 Iconify，Apache-2.0）；菜单栏图标是 `ri:translate`。
- 与腾讯无关。「腾讯」「混元」是其权利人的商标，此处仅用于指明所调用的服务。
- 从源码构建、架构说明与所规避的宿主怪癖都写在 [AGENTS.md](AGENTS.md) 里。

[Apache-2.0](LICENSE)
