import test from "node:test";
import assert from "node:assert/strict";
import { state, resetResult } from "../src/state.js";
import { renderPanel } from "../src/ui/panel.js";
import { renderPopover } from "../src/ui/popover.js";

globalThis.$metrix = { platform: "darwin", invalidate() {} };

function find(key, node = renderPanel()) {
  if (node.props.key === key) return node.props;
  for (const child of node.children) {
    const match = find(key, child);
    if (match) return match;
  }
}

test("历史列表可返回草稿、恢复较早记录，并只在确认后清空", () => {
  resetResult({ source: "hello" });
  state.status = "done";
  state.output = "你好";
  state.draft = "unfinished";
  state.history = Array.from({ length: 20 }, (_, i) => ({
    source: "word " + i, output: "词 " + i, at: 100 - i, target: "zh", style: "casual",
  }));

  find("panel-history").onClick();
  assert.ok(find("hist-19-81"));
  renderPanel().props.shortcuts.Escape();
  assert.equal(find("panel-input").value, "unfinished");
  assert.equal(state.output, "你好");
  assert.ok(find("panel-source-toggle"));
  assert.equal(find("panel-list"), undefined);

  find("panel-history").onClick();
  find("hist-19-81").onClick();
  assert.equal(find("panel-input").value, "word 19");
  assert.equal(state.output, "词 19");
  assert.equal(find("panel-style").value, "casual");
  assert.equal(find("panel-lang").value, "zh");
  assert.equal(find("panel-source-toggle"), undefined);
  assert.ok(find("pop-source-toggle", renderPopover()));

  find("panel-history").onClick();
  find("panel-clear-history").onClick();
  find("confirm-clear-history").onAction(1);
  assert.equal(state.history.length, 20);
  find("panel-clear-history").onClick();
  find("confirm-clear-history").onAction(0);
  assert.equal(state.history.length, 0);
  assert.equal(find("panel-history").disabled, true);
  assert.equal(find("panel-input").value, "word 19");
  assert.equal(state.output, "词 19");
});
