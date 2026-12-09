# AGENTS.md

给接手这个仓库的 agent / 开发者看的实现说明。使用者文档见 [README](README.md)。

产品名：中文「黑燕翻译」，英文「Hy Translate」（`hy` = 黑燕 Hei Yan，与仓库名、`id="hy-translate"`、`HISTORY_KEY` 一致）。引擎是腾讯混元翻译服务 —— 文档里提到「混元 / Hunyuan」时指的都是引擎，不是产品名。

## 架构

```
src/
├─ main.js          Worker 入口：scheduled / event / render + 事件分发表
├─ state.js         状态、重绘节流、瞬时 UI（toast / copied）、resetResult / setFailure
├─ translate.js     翻译编排：唯一 run token、开始 / 重试 / 停止、目标语言与风格、回填历史
├─ image.js         图片 → 本机 OCR → 翻译（截屏 / 拖放 / 粘贴）
├─ shortcut.js      全局快捷键：注册 / 释放 / 触发
├─ clipboard.js     复制译文
├─ popover.js       浮窗固定 / 关闭（pinned 由宿主主导，这里只做镜像）
├─ history.js       localStorage 有界历史
├─ capabilities.js  渲染决策需要的能力探测
├─ speech.js        查词发音（有道公开 mp3 接口 + $metrix.audio）
├─ host.js          宿主调用薄封装：can / quiet / quietAsync + 剪贴板 / 链接 / 设置 / 浮窗 / 面板
├─ errors.js        错误 → { kind, title, detail }（文案唯一来源）
├─ hy/              上游客户端
│  ├─ index.js      请求、统一重试、SSE 读取、分段拼接
│  ├─ session.js    匿名登录（token 只在模块内存）
│  ├─ sse.js        SSE 帧解析（纯函数）
│  ├─ segments.js   分段（纯函数）
│  ├─ word.js       查词信封 → 词条（纯函数）
│  └─ error.js      带 code / status 的错误
├─ langs.js         语言 / 风格 / 场景数据与纯函数
├─ i18n.js          中英文案（键名即英文原文）
├─ format.js        clip / duration
├─ icons.js         ri: 图标名 + 托盘填充路径 SVG
├─ constants.js     常量
└─ ui/
   ├─ node.js       h() / icon / iconButton / toast / placeholder / SURFACE
   ├─ selects.js    语言 / 风格下拉
   ├─ result.js     元信息、原文块、结果正文、错误 / 空态、结果操作按钮
   ├─ word-card.js  查词卡片
   ├─ panel.js      主面板
   ├─ popover.js    划词浮窗
   └─ tray.js       托盘

tests/*.test.js       node --test 单元测试（纯函数 + 编排 + 上游客户端；fetch / $metrix / localStorage 打桩）
scripts/ui-states.py  各 UI 状态自检（/v0/check + fixture + 截图 + 断言 + 布局稳定性）
docs/check-fixture*.json  自检用的模拟响应（假数据）
docs/ui-states/       自检产物目录：图不入库（.gitignore 忽略），只留 report.json
```

依赖方向单向：`ui/* → ui/node|selects|result|word-card → translate|image|clipboard|popover|shortcut|history|capabilities|host|errors|state → hy/* → langs|constants`。`hy/*`、`langs.js`、`format.js`、`errors.js` 不引用 UI，也不读 `$metrix`。

## 上游契约（实测）

- `POST https://translate.hunyuan.tencent.com/api/login/anon`，body `{ deviceId }`（必须是 UUID），响应 `{ userId, token, maxAge, isAnon }`。实测 `maxAge` 为 `0`，按「未知有效期」处理：401/403 或空响应时重新登录一次。
- `POST https://translate.hunyuan.tencent.com/api/v1/translate`
  - 必需请求头：`x-source: pc_plugin`、`x-id: <userId>`、`x-token: <token>`、`content-type: application/json`（缺 `x-source` 直接 401 `X-Source is empty`）。
  - body：`{ source_text, source_language: "auto", target_language, scene, style? }`。
  - 响应是 `text/event-stream`，帧为 chat-completions 形状：首帧带 `detected_language: { code, label, prob }`，随后 `choices[0].delta.content` 增量，`finish_reason: "stop"` 收尾，`data: [DONE]` 结束。
  - token 失效 → 401 `{"error":{"code":"20001","message":"token无效"}}`；非法目标语言 → 400。
  - `scene`：`web_auto`（面板）/ `web_selection`（划词、快捷键、OCR）/ `web_selection_word`（查词）。
  - `style` 用上游码：`academic_paper`、`daily_spoken`、`popular_science`、`business_formal`、`news_report`、`promotion_copy`、`legal_contract`；`default` 不传，`novel` 直通。
  - 查词场景是**真流式**（实测 52 帧、约 430 字节）：`choices[0].delta.content` 里是 JSON 信封的**字符串碎片**，所以原始 delta 绝不能直接渲染。信封字段顺序固定为 `is_word → translated_text → pronunciation → senses → context_explanation`，可以边流边解析出「已经闭合的字段」。
  - **上游偶尔产出非法 JSON**：`pronunciation.text` 的音标值缺引号（实测 `serendipity` → `"text":ˌserənˈdɪpɪti}`），`JSON.parse` 直接失败。`hy/word.js` 的 `repair()` 会给裸标量补引号后再解析；完整解析失败时用渐进解析兜底。
  - 查词场景返回 JSON 信封：`{ is_word, translated_text, pronunciation: { notation, text }, senses: [{ pos: { code, label }, definition, is_context_match, example: { source_text, translated_text } }] }`。
  - 单请求 10000 字符；语言码 **38** 个（见 `src/langs.js`，与上游 README 清单一致）。
- 宿主自动附加的 `X-Requested-With: bar.metrix` 与 `User-Agent: Metrix.Bar/<version>` **实测不影响接口**，所以不要自己发 `User-Agent`。

## 状态机（都是显式的）

| 机器 | 位置 | 状态 | 说明 |
| --- | --- | --- | --- |
| request | `state.status` + `translate.js` 的 `current = { id, controller }` | `idle` / `recognizing` / `streaming` / `done` / `stopped` / `error` | `isCurrent(token)` 是所有异步续点的唯一门闸；只有 `stop()` 与 `beginRun()` 会换 token |
| session | `hy/session.js` 模块变量 | 无 / 有效 / 登录中 | 401/403 与空响应各重试一次（`reauthorize`） |
| image | 复用同一个 run token | 排队 → 识别 → 交给 `translate()` | `capturing` 只用来防止重复弹截屏框 |
| word | `state.word` | `null` → 渐进词条（音标 → 义项）→ 完整词条 | 查词场景不吐原始 delta，只通过 `onWord` 往外送已解析出的字段 |
| speech | `state.speaking` + `speech.js` 的 `player` | 静音 → 播放中 → 复位 | 再点即停；宿主没有「播放结束」事件，按音频时长定时复位 |
| failure | `state.error = { kind, title, detail }` | `request` / `session` / `expired` / `blocked` / `capture` / `screen-permission` / `image` / `unsupported` | 标题只在 `errors.js` 映射；面板、浮窗、托盘都读同一个对象 |
| override | `targetOverride` / `styleOverride` | `null` = 沿用 `<inputs>` | 面板 / 浮窗下拉是会话级覆盖（Worker 不能写普通 input）；回填历史时一并恢复 |
| ui | `pinned` / `showSource` / `copied` / `toast` / `confirmClear` / `dropHover` / `shortcutError` | 布尔或短生命周期 | `pinned` 由宿主主导（`open` / `setPinned` / `selectionPopover` 事件），这里只镜像；`copied` 与 `toast` 由定时器复位 |
| repaint | `state.js` 的 `paintTimer` / `copyTimer` | — | 流式期间 50 ms 合并重绘，状态跃迁立即重绘 |

## 依赖策略（实测：零运行时依赖）

节点用手写 `h()`，图标用 `Icon name="ri:…"`，所以除混元域名外不需要任何网络权限。

| 方案 | `/v0/check`（scheduled）冷启动 | 代价 |
| --- | --- | --- |
| 现状（0 依赖） | **0.03–0.07 s** | — |
| + `destr`（esm.sh） | 0.17 s（热）/ **1.76 s**（首次） | 多一个 `esm.sh` 网络权限、fixture 要为模块 URL 加 http 条目，只省 4 处 `try/catch` → **不引入** |

同组织其他项目的实测结论（不要重复踩）：`ofetch` 冷启动 5.2 s vs 原生 fetch 2.7 s；`es-toolkit` 主包超出 15 s 预算、子路径 404；`date-fns` 冷启动 6.2 s；`zod` / `ufo` / `pretty-bytes` / `dayjs` 均因收益小于体积被否。**瓶颈是模块数量（每个远程模块 = 冷启动多一次 esm.sh 请求），不是包体。**

`build.mjs` 的 `auditApis()` 在 `src/` 出现 `from "https://…"` 时会提示「先实测再决定」。

## 构建与校验

```sh
pnpm install
pnpm build      # src/ → hy-translate.bar
pnpm test       # node --test tests/*.test.js（83 个用例）
pnpm check      # build --check（XML / CDATA / apis 审计 / 构建新鲜度）+ test
```

- `pnpm-workspace.yaml` 里的 `allowBuilds: esbuild` 是 pnpm 12 的构建脚本授权（`package.json` 的 `pnpm.onlyBuiltDependencies` 在 pnpm 12 已不再读取）。
- `auditApis()` 静态扫描 `src/`：**只登记本项目真正用到的** `$metrix.*` 根（`METRIX_CORE` / `METRIX_API_BY_ROOT`）、`$metrix.system` 前缀（`SYSTEM_API_BY_PREFIX`）与 Web API（`WEB_API_CALLS`）；未登记直接失败，注释行不参与扫描。新增宿主能力时先在这里登记。

## 宿主能力边界（实测）

- **自定义请求头 + SSE 可用**：`x-source` / `x-id` / `x-token` 正常送达；`res.body.getReader()` + `TextDecoder` 增量解析正常。
- **响应体必须读完或 cancel**：未读的响应会占住宿主的并发槽（4 个）。401 重试前先 `res.body.cancel()`。
- **`material="transparent"` 去掉 flyout 的外层阴影、填充与边框**（surfaces.md：`solid` / `glass` 都带圆角与阴影）。面板与浮窗根节点用 `ui/node.js` 的 `SURFACE`（`bg-surface border border-border rounded-[10px]`）自绘扁平表面，刻意不加阴影。
- **`tw` 会被宿主解析成原生属性**：`/v0/check` 返回的 `view` 里没有 `tw`，只有 `absolute: true`、`zIndex: 10` 之类；结构断言要按解析后的属性写。
- **原生对齐属性只接受宿主枚举**：`alignItems: "flex-end"` 会报 `native_props: prop value cannot be converted`；对齐一律走 tw（`items-end` / `justify-end`）。
- **fixture 模式必须给图标**：`fixture.icons` 里要列出所有 `ri:…` 名称，否则报 `unmatched fixture icon`。
- **fixture 不接受未知字段**（例如 `$comment` 会 400）。
- **`/v0/check` 的 `steps` 必须配 fixture**，且 fixture 模式下未匹配的请求会被拦截（`unmatched fixture request: POST …/api/login/anon`）——所以「带 steps 的真实网络测试」做不了；真实服务只能通过已安装实例验证。
- **已安装实例的 flyout 面板在宿主无焦点时会自动关闭**：要驱动真实服务需紧轮询 `/ui`，且**每次操作前重读 revision**（一次 `invoke` 会让 revision 变化，旧 revision 返回 409）。
- **`selection-action` 无法用本地 API 注入**：`POST /v0/dashboards/:id/events/selection-action` 返回 202 但不会到达 `event()`；`steps` 里 `action: "event"` 同理。`lifecycle` / `shortcut` / `system` / `outputs` 可以注入。
- **`desktop.captureRegion` 必须是按钮 `onClick` 的第一个 await**，而且**必须由原生按钮点击触发**：用 `/ui/actions` 注入的调用会被宿主拒绝，报 `system operation requires a native button activation`（实测）。`navigator.clipboard.paste()` 同理，必须在原生激活内同步发起。macOS 上还需要「屏幕录制」权限（system-apis.md）。
  - **取消取景不是错误**：文档说取消返回 `null`，但实测宿主会抛 `context canceled`。`image.js` 的 `isCanceled()` 把这类错误当空操作（保持原状、不报错）；只有真正的失败才进 `state.error`。
  - **失败态必须有出口**：`ui/result.js` 的 `errorView` 一定会渲染一个按钮 —— 权限问题 →「打开系统设置」，有原文 →「重试」，其余 →「知道了」（`clearFailure()`）。曾经漏了最后一种，导致「无法截屏」这类错误没有关闭途径、一直挂在面板和菜单栏上。
- **宿主没有内置 TTS**：只有 `$metrix.audio`（播放 WAV/MP3/Ogg 或 PCM），没有 `speak()`。所以发音自己拼 URL：有道公开接口 `https://dict.youdao.com/dictvoice?audio=<词>&type=2&le=<lang>`（实测 mp3，14–16 KB，en/zh/ja/ko/fr 都可用；无效词返回 500）。`audio.load({ url })` 直接吃远程 URL，不需要 Worker 自己 fetch。
  - **不要先探测 `caniuse("audio")`**：实测隔离 check 环境里它返回 `false`，但 `load`/`play` 其实可用（duration 1.776s、play ok）。发音是附加能力，直接 try/catch 更诚实。
  - 新增了 `dict.youdao.com` 网络权限：查词时**单词**会发给有道，这是引入发音的代价（README 已写明）。
- **截图 OCR 仅 macOS**；其他平台直接给「不支持」提示，不静默失败。
- **`selectionPopover.setPinned(pinned)` / `open()` / `close()` 返回 `{ open, pinned }` 状态对象**（`/v0/types` 的 `SelectionPopoverState`），不是布尔：镜像 `state.pinned` 要读 `.pinned`。把整个对象当布尔会让「取消固定」失效——宿主已取消，界面永远显示已固定（已修，见 `src/popover.js` 的 `togglePin`）。pinned 镜像统一走 `syncPinned()`，并用代次丢弃迟到的 `setPinned` 响应（连点 / 关闭后返回不会覆盖新状态）。
- **长文本下的收缩**：`ButtonBase` 需要显式 `grow: 1, shrink: 1` + `tw: "min-w-0"` 才会在长文本时收缩，否则同一行右侧的图标按钮会溢出卡片（已修，见 `ui/result.js` 的 `sourceBlock`）。
- **左对齐约定**：面板与浮窗的所有区块统一内缩 16px（头部 `px-4`、结果 `Scroll` 的 `paddingX: 16`、页脚 `px-4`；原文块按所在容器折算）。原文开关按钮的水平内边距默认 `padX=0`（`padding: [4, padX]`），在面板卡片 `p-3` 里标签与正文左对齐；浮窗没有右侧操作按钮，原文块用外层 `px-2` + `padX: 8` —— 文本仍停在 16px，悬停高亮块左右各外扩 8px，不贴文字也不左右不对称。操作栏按**过滤后的可见动作**判断，空时不渲染（否则 `gap-2` 会让高亮右侧多缩进 8px）。
- **历史用 `localStorage`**：有界 20 条、每字段截断 2000 字符、词条最多 3 个义项；空存储或损坏存储都能正常启动。
- **语言别名**：上游把 `no` 映射成 `nl`（挪威语→荷兰语），我们没有沿用；`src/langs.js` 只保留基础码推不出来的别名（`zh-tw` / `zh-hant` / `zh-hk` → `zh-TR`，`in` → `id`，`tl` → `fil`）。

## 验证

```sh
MB=http://127.0.0.1:2026
AUTH="Authorization: Bearer $MB_TOKEN"   # token 从 Metrix.Bar → Agent → Copy Prompt 取，不要写进任何文件

# 1. 结构与兼容性
curl -fsS -X POST -H "$AUTH" -H "Content-Type: text/plain" \
  --data-binary @hy-translate.bar "$MB/v0/validate"

# 2. 单元测试（离线）
pnpm test

# 3. 各 UI 状态自检（离线，fixture）
MB_TOKEN=$MB_TOKEN python3 scripts/ui-states.py
MB_TOKEN=$MB_TOKEN ONLY=popover python3 scripts/ui-states.py   # 只跑名字里含 popover 的

# 4. 真实服务（已安装实例）：注入 shortcut 打开面板 → 紧轮询 /ui → 每次操作前重读 revision
curl -fsS -X POST -H "$AUTH" -H "Content-Type: application/json" -d '{}' \
  "$MB/v0/dashboards/$ID/events/shortcut"
curl -fsS -H "$AUTH" "$MB/v0/dashboards/$ID/ui"
curl -fsS -X POST -H "$AUTH" -H "Content-Type: application/json" \
  -d '{"instance":147,"revision":13,"target":{"key":"panel-input"},"action":"invoke","handler":"onChange","args":["hello world"]}' \
  "$MB/v0/dashboards/$ID/ui/actions"
```

**`scripts/ui-states.py`** 渲染 32 个状态（面板空态 / 草稿 / 翻译中 / 翻译中有输出 / 完成 / 深色 / 历史 / 清空确认 / 拖入提示 / 已停止 / 快捷键失败 / 超长分段 / 5 种请求错误 / 4 种图片与权限错误 / 取景取消不报错 / 查词 4 态（完成 / 流式中 / 部分字段 / 朗读中）/ 浮窗 6 态），断言关键文案、托盘错误串、`{valid, diagnostics}`，并做**跨状态布局稳定性检查**：

- 面板操作槽 `panel-action` 宽度在所有面板状态恒为 `ACTION_WIDTH`（提交按钮与停止按钮等宽，切换不推挤左侧）；
- 浮窗头部下拉与页脚元信息左边缘对齐（像素级，±2 DIP）——页脚不放 Spinner 槽位，忙碌状态由结果区与红色停止按钮表达；
- 拖入提示必须是绝对定位覆盖层，且与「无悬停」状态相比输入区以下的像素变化 < 0.5%（旧实现插入一行会位移 4.5%）。

产物：`docs/ui-states/<状态>.webp`、`sheet-N.webp`、`report.json`。**图不入库**（`.gitignore` 忽略 `docs/ui-states/*.webp`），仓库只保留 `report.json` 作为最近一次自检的基线；本地跑一次脚本即全量重生成，README 的 3 张截图就出自其中的 `04-panel-done` / `17-panel-word` / `20-popover-done`。

**打点变体**（脚本内部生成，不进仓库）：把 `auto: "web_auto"` 改成 `auto: "web_selection_word"`、把 `panel: renderPanel()` 改成 `panel: renderPopover()`、或在 `scheduled` 开头注入 `state.status` / `state.error` / `state.pinned` —— 因为这些状态在真实面板里无法通过 UI 触发（宿主不允许注入 `selection-action`，浮窗也不是截图目标）。注意：注入 `state.support.*` 必须在 `probeCapabilities()` 之后，否则会被覆盖。

**真实服务已验证**（重构后）：匿名登录 → 翻译 → SSE → 历史 → 本地化元信息全链路正常（`检测到 英语 · 45 字符 · 705 ms`）。

## 已知未验证项

- **菜单栏模板图标**没有在真实菜单栏里截图验证（`screencapture` 在本机无屏幕录制权限）。已改为填充路径图标，并在宿主 `Image` 组件的 18 / 22 / 32 / 48 px 下验证清晰可辨；真实菜单栏观感仍需人工确认。
- **`material="transparent"` 在真实 flyout 上的观感**（自绘表面是否与宿主窗口贴合、有无圆角溢出）需要人工确认；隔离 check 只能验证属性合法与内容正确。
- **划词动作与划词浮窗**没有在真实划词中验证（宿主事件无法注入）；浮窗与查词的渲染已用打点变体 + 模拟响应验证，划词链路本身与快捷键、面板共用同一段 `translate()`。
- **截图 OCR 全链路**（交互取景 → 本机 Vision OCR → 翻译）无法自动化验证：宿主要求原生按钮点击（API 注入会被拒绝），且本机 agent 进程没有屏幕录制权限（`screencapture` 报 `could not create image from display`）。已验证能力探测为真（真实实例面板里有截图 / 粘贴按钮）、失败时的错误态与托盘文案、拖放目标生效，以及图片失败分支的文案。
