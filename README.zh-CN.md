# 黑燕翻译

[English](README.md) · **简体中文**

菜单栏里的翻译，零配置。

黑燕翻译（Hy Translate）是一个 [Metrix.Bar](https://metrix.bar) 菜单栏看板：用腾讯混元翻译服务翻译划词、截图与输入的文本 —— 不需要填写 API Key、账号或模型。

<img src="docs/screenshot.webp" width="520" alt="面板：目标语言与风格、输入框、流式结果与最近历史">

## 安装

点开下面的链接，再打开下载好的文件即可 —— Metrix.Bar 直接导入 `.bar`。

- [`hy-translate.bar`](https://cdn.jsdelivr.net/gh/0tt0/hy-translate-bar@v0.1.0/hy-translate.bar)

也可以把下面这行粘到浏览器地址栏，直接从 CDN 导入：

```text
metrixbar://install?url=https%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2F0tt0%2Fhy-translate-bar%40v0.1.0%2Fhy-translate.bar&sha256=17439dcce041dd6bb2b6b9239212bf4b005dcb3e051fc9f0a6a18e26bad56660
```

GitHub 渲染 Markdown 时会剥离自定义协议，所以这里以可复制文本给出。也可以把仓库里的 `hy-translate.bar` 直接拖到 Metrix.Bar 上。

看板语言跟随 Metrix.Bar 的显示语言：`zh*` 用简体中文，其余用英文。语言在 Worker 创建时确定，切换系统或宿主语言后需要重载看板。

## 你会得到

- **划词动作** —— 在任意应用的划词栏选「翻译」（单个单词可选「查词」），结果在选区旁的浮窗里显示，可固定、复制、重试、停止。
- **输入 / 粘贴面板** —— `Cmd/Ctrl+Enter` 翻译，流式输出，并显示检测到的语言、字符数与耗时。
- **查词** —— 音标、词性、释义、是否符合语境、双语例句；字段随流式响应逐个补上（原始的 JSON 信封不会露出来）。点喇叭可以听发音。
- **截图 OCR** —— 截取屏幕区域、把图片拖到面板或菜单栏图标、或直接粘贴图片；文字在本机识别（macOS Vision）后翻译。
- **38 种语言加「自动」**，9 种风格（默认、学术论文、口语、科普、商务、新闻、营销文案、小说、法律合同）。
- **可选全局快捷键** —— 有选区时翻译并弹浮窗，无选区时打开面板。
- **最近历史** —— 最近 20 条翻译，一键回填，清空需二次确认。
- **浅色 / 深色主题**跟随宿主；面板是扁平表面，没有外层阴影。

<img src="docs/screenshot-word.webp" width="520" alt="查词：音标、释义与双语例句">

<img src="docs/screenshot-popover.webp" width="520" alt="选区旁的划词浮窗">

## 怎么用

- 面板内：`Cmd/Ctrl+Enter` 翻译，`Cmd/Ctrl+R` 重试，`Cmd/Ctrl+C` 复制结果，`Esc` 清空输入。
- 目标语言与风格可在面板或看板设置里切换。面板里的选择会在本次会话内覆盖设置值；回填历史时会把它的语言与风格一并恢复。
- 把图片拖到面板或菜单栏图标、往输入框粘贴图片，或点裁剪按钮截取屏幕区域。
- 全局快捷键在看板设置里配置；用快捷键读取选区还需要打开「读取选中文本」隐私开关。

## 需要知道

- 服务是匿名的：看板首次使用时自动登录，会话**只保存在内存里**。重启 App 或重载看板会重新登录。
- 发音使用 [有道词典](https://dict.youdao.com) 的公开音频接口：点喇叭时，该单词会被发给有道以取回 MP3。除此之外的内容只会发往翻译服务。
- 这是腾讯混元翻译服务的**非官方**客户端。被翻译的文本会发送到该服务；可用性、限流与译文质量都不保证，与腾讯无隶属或授权关系。重要内容请自行核验。
- 截图 OCR 在本机运行，仅 macOS 可用。Linux Wayland 下划词动作不可用（宿主限制）。
- 单次请求最多 10000 字符；更长的文本按空行分段后依次翻译。划词动作最多 8000 字符，面板不限。

## 开发

架构、显式状态机、依赖策略（零运行时依赖，附实测数据）与宿主能力边界见 [AGENTS.md](AGENTS.md)。

```sh
pnpm install
pnpm build   # src/ → hy-translate.bar
pnpm test    # 76 个单元测试（纯函数、请求编排、上游客户端）
pnpm check   # XML 良构、脚本语法、apis 审计、构建新鲜度 + 测试
```

UI 状态自检 —— 用模拟响应渲染 32 个状态，断言文案与布局稳定性，截图输出到 [`docs/ui-states/`](docs/ui-states)：

```sh
MB_TOKEN=<Metrix.Bar → Agent → Copy Prompt 里的 token> python3 scripts/ui-states.py
```

## 致谢与许可

- 上游契约（匿名登录、请求头、场景、风格、SSE 形状）学自 [cdredfox/magpie-hy-translate](https://github.com/cdredfox/magpie-hy-translate)（MIT）。本看板是独立实现，未复制其代码。
- 图标来自 [Remix Icon](https://remixicon.com)（经 Iconify，Apache-2.0），菜单栏图标为 `ri:translate`。
- 与腾讯无关联。「腾讯」「混元」为其权利人的商标，此处仅用于标识服务。

[Apache-2.0](LICENSE)。
