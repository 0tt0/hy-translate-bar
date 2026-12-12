#!/usr/bin/env python3
"""各 UI 状态自检：用 Metrix.Bar 本地 API 的 /v0/check（隔离 Worker + fixture）渲染每个状态，
截图、断言关键文案与布局稳定性，并拼成对照图。

用法：
    MB_TOKEN=<Agent → Copy Prompt 里的 Bearer token> python3 scripts/ui-states.py

可选环境变量：
    MB        本地 API 根地址（默认 http://127.0.0.1:2026）
    OUT       输出目录（默认 docs/ui-states）
    ONLY      只跑名字里包含该子串的状态

产物：<状态名>.webp、sheet-N.webp（对照图）、report.json（断言结果）。
全部响应来自 fixture，不触碰真实翻译服务；token 只经环境变量传入，不写入任何文件。

无法通过 UI 触发的状态（浮窗、查词、图片失败分支）用「打点变体」：在构建产物的
scheduled 开头注入状态或把面板换成浮窗树。这些变体只用于自检，不进仓库。
"""
import base64
import json
import os
import shutil
import subprocess
import sys

MB = os.environ.get("MB", "http://127.0.0.1:2026").rstrip("/")
TOKEN = os.environ.get("MB_TOKEN", "")
OUT = os.environ.get("OUT", "docs/ui-states")
ONLY = os.environ.get("ONLY", "")
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

if not TOKEN:
    sys.exit("需要 MB_TOKEN（Metrix.Bar → Agent → Copy Prompt）")

BASE = open(os.path.join(REPO, "hy-translate.bar"), encoding="utf8").read()
FIXTURE = json.load(open(os.path.join(REPO, "docs/check-fixture.json"), encoding="utf8"))
WORD_FIXTURE = json.load(open(os.path.join(REPO, "docs/check-fixture-word.json"), encoding="utf8"))
LOGIN_URL = "https://translate.hunyuan.tencent.com/api/login/anon"
TRANSLATE_URL = "https://translate.hunyuan.tencent.com/api/v1/translate"

SAMPLE = "The quarterly results exceeded expectations, and the team shipped the new dashboard ahead of schedule."
SAMPLE2 = "Please review the attached contract before Friday."
LONG = ("Quarterly revenue grew by twelve percent. " * 200) + "\n\n" + ("Costs stayed flat. " * 200)

SSE_DONE = next(e["body"] for e in FIXTURE["http"] if e["url"] == TRANSLATE_URL)
SSE_WORD = next(e["body"] for e in WORD_FIXTURE["http"] if e["url"] == TRANSLATE_URL)
# 朗读用的静音 mp3（只在点喇叭时需要，放在每个 fixture 里无害）
TTS_HTTP = [e for e in WORD_FIXTURE["http"] if "dictvoice" in e["url"]]
SSE_BLOCKED = (
    'data: {"choices":[],"detected_language":{"code":"en","label":"英语","prob":0.9}}\n\n'
    'data: {"choices":[{"index":0,"delta":{"content":""},"finish_reason":"content_filter"}]}\n\n'
    "data: [DONE]\n\n"
)
SSE_EMPTY = (
    'data: {"choices":[],"detected_language":{"code":"en","label":"英语","prob":0.9}}\n\n'
    'data: {"choices":[{"index":0,"delta":{"content":""},"finish_reason":"stop"}]}\n\n'
    "data: [DONE]\n\n"
)

# 构建产物里的打点锚点（改了 src/ 的结构后要同步这里）
SCHED_HEAD = "  async scheduled(env) {"
SCHED = "    await Promise.all([syncShortcut(state.inputs.shortcut), probeCapabilities()]);"
POPOVER = ("      panel: renderPanel(),", "      panel: renderPopover(),")
WORD_SCENE = ('  auto: "web_auto",', '  auto: "web_selection_word",')
START = "translate2"  # 编排入口在产物里的名字


def fixture(translate_body=None, translate_status=200, login_status=200, login_body=None, system=None):
    fx = {
        "now": FIXTURE["now"],
        "icons": FIXTURE["icons"],
        "http": [
            {
                "method": "POST",
                "url": LOGIN_URL,
                "status": login_status,
                "body": login_body if login_body is not None else FIXTURE["http"][0]["body"],
            },
            {
                "method": "POST",
                "url": TRANSLATE_URL,
                "status": translate_status,
                "body": translate_body if translate_body is not None else SSE_DONE,
            },
            *TTS_HTTP,
        ],
    }
    if system:
        fx["system"] = system
    return fx


def patch(source, replacements):
    out = source
    for old, new in replacements:
        if old not in out:
            sys.exit(f"打点目标不存在（构建产物变了？）: {old[:70]}")
        out = out.replace(old, new, 1)
    return out


def inject(code):
    """在 scheduled 开头注入状态。"""
    return patch(BASE, [(SCHED_HEAD, SCHED_HEAD + "\n    " + code)])


def start(text, scene, app=None):
    extra = f', sourceApp: "{app}"' if app else ""
    return f'{START}({{ text: {json.dumps(text)}, scene: {scene}{extra} }})'


TRANSLATE_STEPS = [
    {"action": "invoke", "target": {"key": "panel-input"}, "handler": "onChange", "args": [SAMPLE]},
    {"action": "invoke", "target": {"key": "panel-action"}, "handler": "onClick"},
]
RENDERS = [{"action": "render"} for _ in range(8)]

STATES = []


def state(name, *, source=None, fx=None, steps=None, scheduled=False, theme="light", expect=(), absent=(), tray_error=None):
    STATES.append({
        "name": name,
        "source": source or BASE,
        "fixture": fx or fixture(),
        "steps": steps,
        "scheduled": scheduled,
        "theme": theme,
        "expect": list(expect),
        "absent": list(absent),
        "tray_error": tray_error,
    })


# ── 面板：正常流 ────────────────────────────────────────────────
state("01-panel-empty", steps=[{"action": "render"}], expect=["Nothing to translate yet"])
state("02-panel-draft", steps=[TRANSLATE_STEPS[0], {"action": "render"}], expect=["chars", "Translate to Chinese"], absent=["Nothing to translate yet"])
state("03-panel-streaming", source=inject(
    f'state.status = "streaming"; state.source = {json.dumps(SAMPLE)}; state.draft = {json.dumps(SAMPLE)};'
), scheduled=True, expect=["Translating"])
state("03b-panel-streaming-output", source=inject(
    f'state.status = "streaming"; state.source = {json.dumps(SAMPLE)}; state.draft = {json.dumps(SAMPLE)};'
    ' state.output = "季度业绩超出预期，";'
), scheduled=True, expect=["季度业绩超出预期，"])
state("04-panel-done", steps=TRANSLATE_STEPS + RENDERS, expect=["季度业绩超出预期", "Recent", "English  →  Chinese"], absent=[SAMPLE[:20], "Source"])
state("04b-panel-edited", steps=[
    *TRANSLATE_STEPS, *RENDERS,
    {"action": "invoke", "target": {"key": "panel-input"}, "handler": "onChange", "args": [SAMPLE2]},
    {"action": "render"},
], expect=["Source", SAMPLE[:20], "季度业绩超出预期"])
state("05-panel-done-dark", steps=TRANSLATE_STEPS + RENDERS, theme="dark", expect=["季度业绩超出预期"])
HISTORY = {"action": "invoke", "target": {"key": "panel-history"}, "handler": "onClick"}
state("06-panel-history", steps=[
    TRANSLATE_STEPS[0], TRANSLATE_STEPS[1], *RENDERS,
    {"action": "invoke", "target": {"key": "panel-input"}, "handler": "onChange", "args": [SAMPLE2]},
    {"action": "invoke", "target": {"key": "panel-action"}, "handler": "onClick"},
    *RENDERS, HISTORY, {"action": "render"},
], expect=["Recent", "Back", SAMPLE[:20], SAMPLE2[:20]])
state("07-panel-confirm-clear", steps=[
    TRANSLATE_STEPS[0], TRANSLATE_STEPS[1], *RENDERS,
    HISTORY,
    {"action": "invoke", "target": {"key": "panel-clear-history"}, "handler": "onClick"},
    {"action": "render"},
], expect=["Clear 1 history item?"])
state("08-panel-drop-hover", steps=[
    TRANSLATE_STEPS[0],
    {"action": "invoke", "target": {"key": "hy-panel"}, "handler": "onDragOver", "args": [{"over": True}]},
    {"action": "render"},
], expect=["Drop to OCR and translate"])
state("09-panel-stopped", source=inject(
    f'state.status = "stopped"; state.source = {json.dumps(SAMPLE)}; state.output = "季度业绩超出预期。";'
), scheduled=True, expect=["Stopped"])
state("10-panel-shortcut-error", source=inject(
    'state.shortcutError = "Shortcut unavailable: already in use";'
), scheduled=True, expect=["Shortcut unavailable"])
state("11-panel-segments", steps=[
    {"action": "invoke", "target": {"key": "panel-input"}, "handler": "onChange", "args": [LONG]},
    {"action": "invoke", "target": {"key": "panel-action"}, "handler": "onClick"},
    *RENDERS,
], expect=["季度业绩超出预期"])

# ── 面板：错误分支 ──────────────────────────────────────────────
state("12-panel-error-session", fx=fixture(login_status=401, login_body='{"error":{"message":"login refused"}}'),
      steps=TRANSLATE_STEPS + RENDERS, expect=["Anonymous sign-in failed.", "HTTP 401"],
      tray_error="Anonymous sign-in failed.")
state("13-panel-error-request", fx=fixture(translate_status=500, translate_body='{"error":{"message":"upstream exploded"}}'),
      steps=TRANSLATE_STEPS + RENDERS, expect=["Translation failed", "HTTP 500"],
      tray_error="Translation failed")
state("14-panel-error-ratelimit", fx=fixture(translate_status=429, translate_body='{"error":{"message":"slow down"}}'),
      steps=TRANSLATE_STEPS + RENDERS, expect=["Too many requests"], tray_error="Translation failed")
state("15-panel-error-blocked", fx=fixture(translate_body=SSE_BLOCKED),
      steps=TRANSLATE_STEPS + RENDERS, expect=["Content was blocked"], tray_error="Content was blocked")
state("16-panel-error-expired", fx=fixture(translate_body=SSE_EMPTY),
      steps=TRANSLATE_STEPS + RENDERS, expect=["Sign-in expired", "Retry to sign in again"],
      tray_error="Sign-in expired")

# ── 取景取消：不算失败，回到空态（fixture 不能桩 desktop.captureRegion，只能改产物） ──
CANCEL_STUB = (
    'await $metrix.system("desktop.captureRegion")',
    'await Promise.reject(new Error("context canceled"))',
)
state("28-panel-capture-canceled", source=patch(BASE, [
    CANCEL_STUB,
    (SCHED, SCHED + "\n    state.support.capture = true; state.support.ocr = true;"),
]), scheduled=True,
      steps=[{"action": "invoke", "target": {"key": "panel-ocr"}, "handler": "onClick"}] + RENDERS,
      expect=["Nothing to translate yet"], absent=["Couldn’t capture screen", "Screen recording"], tray_error=None)

# ── 查词 ───────────────────────────────────────────────────────
# fixture 是真实捕获的查词流：整段 JSON 非法（音标缺引号），验证容错后词条卡片正常。
state("17-panel-word", source=patch(BASE, [
    WORD_SCENE,
    (SCHED, "    await Promise.all([syncShortcut(state.inputs.shortcut), probeCapabilities(), "
            + start("serendipity", "SCENES.word", "Notes") + "]);"),
]), fx=fixture(translate_body=SSE_WORD), scheduled=True,
      expect=["serendipity", "Finding that little bookshop", "Matches context", "ˌserənˈdɪpɪti"],
      absent=['"is_word"', "translated_text"])

# 查词流式期间：字段还没到位时只能看到「正在查词…」，不能看见 JSON。
state("29-panel-word-streaming", source=patch(BASE, [
    WORD_SCENE,
    (SCHED_HEAD, SCHED_HEAD + '\n    state.status = "streaming"; state.scene = SCENES.word;'
     ' state.draft = "serendipity";'),
]), scheduled=True, expect=["Looking up"], absent=['"', "is_word", "translated_text"])

# 查词完成后点喇叭：验证真的能加载音频并进入播放态（fixture 里有一条静音 mp3）。
WORD_DONE = (SCHED_HEAD, SCHED_HEAD + '\n    state.status = "done"; state.source = "serendipity";'
             ' state.detected = { code: "en", label: "英语" }; state.scene = SCENES.word;'
             ' state.word = { text: "机缘巧合", pronunciation: "ˌserənˈdɪpɪti", senses: [{ pos: "n.",'
             ' definition: "偶然的幸运", contextMatch: false, exampleSource: "", exampleTarget: "" }] };')
state("31-panel-word-speaking", source=patch(BASE, [WORD_SCENE, WORD_DONE]),
      fx=fixture(translate_body=SSE_WORD), scheduled=True,
      steps=[{"action": "invoke", "target": {"key": "word-speak"}, "handler": "onClick"}] + RENDERS,
      expect=["ˌserənˈdɪpɪti", "偶然的幸运"], absent=["Couldn’t", "failed"])

# 查词流式期间：音标先到，词条卡片先出这一行（义项随后追加）。
state("30-panel-word-partial", source=patch(BASE, [
    WORD_SCENE,
    (SCHED_HEAD, SCHED_HEAD + '\n    state.status = "streaming"; state.scene = SCENES.word;'
     ' state.draft = "serendipity";'
     ' state.word = { text: "机缘巧合", pronunciation: "ˌserənˈdɪpɪti", senses: [] };'),
]), scheduled=True, expect=["ˌserənˈdɪpɪti"], absent=['"is_word"', "translated_text"])

# ── 划词浮窗（把浮窗树当作面板渲染，仅用于自检） ─────────────────
POP = patch(BASE, [POPOVER])
state("18-popover-idle", source=POP, scheduled=True, expect=["Nothing to translate yet"])
state("19-popover-streaming", source=patch(BASE, [
    POPOVER,
    (SCHED_HEAD, SCHED_HEAD + '\n    state.status = "streaming"; state.source = ' + json.dumps(SAMPLE)
     + "; state.scene = SCENES.selection;"),
]), scheduled=True, expect=["Translating"])
state("20-popover-done", source=patch(BASE, [
    POPOVER,
    (SCHED, "    await Promise.all([syncShortcut(state.inputs.shortcut), probeCapabilities(), "
            + start(SAMPLE, "SCENES.selection", "Notes") + "]);"),
]), scheduled=True, expect=["季度业绩超出预期"])
state("21-popover-pinned", source=patch(BASE, [
    POPOVER,
    (SCHED_HEAD, SCHED_HEAD + "\n    state.pinned = true;"),
    (SCHED, "    await Promise.all([syncShortcut(state.inputs.shortcut), probeCapabilities(), "
            + start(SAMPLE, "SCENES.selection", "Notes") + "]);"),
]), scheduled=True, expect=["季度业绩超出预期"])
state("22-popover-error", source=patch(BASE, [
    POPOVER,
    (SCHED, "    await Promise.all([syncShortcut(state.inputs.shortcut), probeCapabilities(), "
            + start(SAMPLE, "SCENES.selection") + "]);"),
]), fx=fixture(translate_status=500, translate_body='{"error":{"message":"upstream exploded"}}'),
      scheduled=True, expect=["Translation failed"], tray_error="Translation failed")
state("23-popover-stopped", source=patch(BASE, [
    POPOVER,
    (SCHED_HEAD, SCHED_HEAD + '\n    state.status = "stopped"; state.source = ' + json.dumps(SAMPLE)
     + '; state.output = "季度业绩超出预期。";'),
]), scheduled=True, expect=["Stopped"])


# ── 图片失败分支（无法在 check 里跑 OCR，注入状态） ───────────────
state("24-panel-error-image-empty", source=inject(
    'state.status = "error"; state.error = failure("image", { title: tr("No text found in the image.") });'
), scheduled=True, expect=["No text found in the image.", "Dismiss"], tray_error="No text found in the image.")
state("25-panel-error-image-large", source=inject(
    'state.status = "error"; state.error = failure("image", { title: tr("Image too large"),'
    ' detail: tr("Images must be under 8 MiB.") });'
), scheduled=True, expect=["Image too large", "8 MiB", "Dismiss"], tray_error="Image too large")
state("26-panel-error-unsupported", source=inject(
    'state.status = "error"; state.error = failure("unsupported",'
    ' { detail: tr("Screenshot OCR is only available on macOS.") });'
), scheduled=True, expect=["Couldn’t recognize text", "macOS", "Dismiss"], tray_error="Couldn’t recognize text")
state("27-panel-error-screen-permission", source=patch(BASE, [
    (SCHED_HEAD, SCHED_HEAD + '\n    state.status = "error";'
     ' state.error = failure("screen-permission", { detail: "Screen Recording is off for Metrix.Bar." });'),
    # 能力位必须在探测之后注入，否则会被 probeCapabilities 覆盖
    (SCHED, SCHED + "\n    state.support.screenRecording = true; repaint();"),
]), scheduled=True, expect=["Screen recording access is off", "Open Settings"],
      tray_error="Screen recording access is off")


def collect_texts(node, out):
    if isinstance(node, dict):
        props = node.get("props") or {}
        if node.get("type") in ("Text", "MarkdownStream", "Badge", "AlertDialog", "PrimaryButton", "Button"):
            value = props.get("text") or props.get("content") or props.get("title") or ""
            if value:
                out.append(str(value))
        for child in node.get("children") or []:
            collect_texts(child, out)
    elif isinstance(node, list):
        for child in node:
            collect_texts(child, out)


def find_node(node, key, path=()):
    """按 props.key 找节点，返回 (节点, 子节点下标路径)。"""
    if isinstance(node, dict):
        if (node.get("props") or {}).get("key") == key:
            return node, path
        for index, child in enumerate(node.get("children") or []):
            found = find_node(child, key, path + (index,))
            if found:
                return found
    elif isinstance(node, list):
        for index, child in enumerate(node):
            found = find_node(child, key, path + (index,))
            if found:
                return found
    return None


def to_webp(png, webp):
    if shutil.which("cwebp"):
        subprocess.run(["cwebp", "-quiet", "-q", "90", png, "-o", webp], check=False)
        return webp if os.path.exists(webp) else png
    return png


def build_sheets(rows):
    try:
        from PIL import Image, ImageDraw
    except ImportError:
        print("未安装 Pillow，跳过对照图")
        return []
    cols, per_sheet, scale, label_h = 4, 8, 0.5, 26
    sheets = []
    for index in range(0, len(rows), per_sheet):
        chunk = rows[index:index + per_sheet]
        first = Image.open(os.path.join(REPO, chunk[0]["image"]))
        width, height = int(first.width * scale), int(first.height * scale)
        rows_count = (len(chunk) + cols - 1) // cols
        canvas = Image.new("RGB", (cols * (width + 12) + 12, rows_count * (height + label_h + 12) + 12), (30, 30, 34))
        draw = ImageDraw.Draw(canvas)
        for i, row in enumerate(chunk):
            x = 12 + (i % cols) * (width + 12)
            y = 12 + (i // cols) * (height + label_h + 12)
            image = Image.open(os.path.join(REPO, row["image"])).convert("RGB").resize((width, height), Image.LANCZOS)
            canvas.paste(image, (x, y + label_h))
            draw.text((x + 4, y + 6), row["name"], fill=(235, 235, 240))
        png = os.path.join(OUT, f"sheet-{len(sheets) + 1}.png")
        canvas.save(png)
        sheets.append(to_webp(png, png[:-4] + ".webp"))
        os.remove(png)
    return sheets


def left_edge(path, y0, y1, start=12):
    """跳过面板边框，取带内第一处非背景像素的 x（DIP）。"""
    from PIL import Image
    image = Image.open(os.path.join(REPO, path)).convert("RGB")
    pixels = image.load()
    background = pixels[700, (y0 + y1) // 2]
    for x in range(start, image.width):
        for y in range(y0, y1):
            r, g, b = pixels[x, y]
            if abs(r - background[0]) + abs(g - background[1]) + abs(b - background[2]) > 40:
                return round(x / 2, 1)
    return None


def bottom_band(path):
    """输入区以下的部分：拖入提示若推挤布局，这里会整体位移。"""
    from PIL import Image
    image = Image.open(os.path.join(REPO, path)).convert("RGB")
    width, height = image.size
    return image.crop((0, int(height * 0.5), width, height))


def cross_check(report):
    """跨状态检查：状态切换不能引起布局抖动。"""
    problems = []
    by_name = {row["name"]: row for row in report}

    widths = {row["name"]: row["slots"].get("panel-action") for row in report if "panel-action" in row["slots"]}
    if len(set(widths.values())) > 1:
        problems.append(f"面板操作槽宽度不一致：{widths}")

    # 浮窗：头部下拉与页脚元信息必须左对齐（同一 16px 内缩）
    for row in report:
        if not row["name"].startswith(("18-", "19-", "20-", "21-", "22-", "23-")) or not row.get("image"):
            continue
        try:
            header = left_edge(row["image"], 40, 80)
            footer = left_edge(row["image"], 620, 645)
        except ImportError:
            break
        if header is None or footer is None:
            continue
        # 元信息为空时页脚没有文字，量到的是右侧图标（>300 DIP），跳过。
        if footer > 300:
            continue
        if abs(header - footer) > 2:
            problems.append(f"{row['name']} 头部({header})与页脚({footer})左边缘未对齐")

    draft, hover = by_name.get("02-panel-draft"), by_name.get("08-panel-drop-hover")
    if not (draft and hover):
        return problems  # 只跑了部分状态（ONLY）时跳过跨状态检查
    if not hover.get("overlay_absolute"):
        problems.append("拖入提示不是绝对定位覆盖层，会推挤输入区")
    if draft.get("image") and hover.get("image"):
        try:
            from PIL import ImageChops
            diff = ImageChops.difference(bottom_band(draft["image"]), bottom_band(hover["image"]))
            changed = sum(1 for pixel in diff.convert("L").getdata() if pixel > 8)
            ratio = changed / (diff.width * diff.height)
            if ratio > 0.005:
                problems.append(f"拖入提示导致输入区以下内容位移（{ratio:.2%} 像素变化）")
        except ImportError:
            print("未安装 Pillow，跳过像素级抖动检查")
    return problems


def main():
    os.makedirs(OUT, exist_ok=True)
    report = []
    for item in STATES:
        if ONLY and ONLY not in item["name"]:
            continue
        body = {
            "source": item["source"],
            "tree": True,
            "fixture": item["fixture"],
            "screenshot": {"target": "panel", "theme": item["theme"], "width": 440, "height": 340 if "popover" in item["name"] else 410, "scale": 2},
        }
        if item["scheduled"]:
            body["scheduled"] = True
        if item["steps"]:
            body["steps"] = item["steps"]
        req = os.path.join(OUT, ".req.json")
        with open(req, "w", encoding="utf8") as fh:
            json.dump(body, fh, ensure_ascii=False)
        proc = subprocess.run(
            ["curl", "-sS", "-m", "180", "-H", f"Authorization: Bearer {TOKEN}",
             "-H", "Content-Type: application/json", "--data-binary", f"@{req}", f"{MB}/v0/check"],
            capture_output=True, text=True, check=False,
        )
        os.remove(req)
        try:
            resp = json.loads(proc.stdout)
        except json.JSONDecodeError:
            report.append({"name": item["name"], "ok": False, "error": (proc.stdout + proc.stderr)[:300]})
            print("✗", item["name"], "响应异常")
            continue

        view = (resp.get("steps") or [{}])[-1].get("view") or resp.get("view") or {}
        panel = view.get("panel")
        texts = []
        collect_texts(panel, texts)
        tray_error = (view.get("tray") or {}).get("error")
        shot = resp.get("screenshot") or {}
        png = None
        if shot.get("data_base64"):
            png = os.path.join(OUT, item["name"] + ".png")
            with open(png, "wb") as fh:
                fh.write(base64.b64decode(shot["data_base64"]))
            png = to_webp(png, png[:-4] + ".webp")
            if png.endswith(".webp"):
                os.remove(os.path.join(OUT, item["name"] + ".png"))

        slots = {}
        for key in ("panel-action",):
            found = find_node(panel, key)
            if found:
                slots[key] = (found[0].get("props") or {}).get("width")
        input_node = find_node(panel, "panel-input")
        overlay = find_node(panel, "panel-drop")
        overlay_absolute = bool((overlay[0].get("props") or {}).get("absolute")) if overlay else False

        missing = [needle for needle in item["expect"] if not any(needle in text for text in texts)]
        leaked = [needle for needle in item.get("absent", []) if any(needle in text for text in texts)]
        if leaked:
            missing = missing + [f"不该出现：{needle}" for needle in leaked]
        tray_ok = item["tray_error"] is None or tray_error == item["tray_error"]
        ok = bool(resp.get("valid")) and not resp.get("diagnostics") and not missing and tray_ok and bool(shot.get("data_base64"))
        report.append({
            "name": item["name"],
            "ok": ok,
            "valid": resp.get("valid"),
            "diagnostics": resp.get("diagnostics"),
            "missing": missing,
            "tray_error": tray_error,
            "tray_ok": tray_ok,
            "slots": slots,
            "input_path": list(input_node[1]) if input_node else None,
            "overlay_absolute": overlay_absolute,
            "texts": texts[:14],
            "image": os.path.relpath(png, REPO) if png else None,
        })
        print(("✓" if ok else "✗"), item["name"], "| tray_error=", tray_error, "| missing=", missing,
              "| slots=", slots, "| diag=", json.dumps(resp.get("diagnostics"), ensure_ascii=False)[:160])

    problems = cross_check(report)
    for problem in problems:
        print("✗ 布局稳定性:", problem)

    with open(os.path.join(OUT, "report.json"), "w", encoding="utf8") as fh:
        json.dump(report, fh, ensure_ascii=False, indent=2)
    sheets = build_sheets([row for row in report if row.get("image") and os.path.exists(os.path.join(REPO, row["image"]))])
    failed = [row["name"] for row in report if not row["ok"]] + problems
    print("\n对照图:", [os.path.relpath(path, REPO) for path in sheets])
    print("失败状态:", failed or "无")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
