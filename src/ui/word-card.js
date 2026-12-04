// 查词卡片：音标、词性、释义、例句。

import { iconButton } from "./node.js";
import { ICON } from "../icons.js";
import { state } from "../state.js";
import { speak } from "../speech.js";
import { tr } from "../i18n.js";
import { h } from "./node.js";

/** 朗读按钮：读的是**源词**（查的是外语词），语言用上游检测到的源语言。 */
function speakButton(langCode) {
  const on = state.speaking;
  return iconButton(
    "word-speak",
    on ? ICON.speakerOn : ICON.speaker,
    on ? tr("Stop pronunciation") : tr("Play pronunciation"),
    () => {
      void speak(state.source, langCode);
    },
    { active: on },
  );
}

export function wordCard(word, langCode = "") {
  const children = [];
  const speaker = speakButton(langCode);

  if (word.pronunciation) {
    children.push(
      h(
        "Row",
        { tw: "items-center gap-2 flex-wrap" },
        h("Text", { text: tr("Pronunciation"), tw: "text-[11px] font-semibold text-textMuted" }),
        h("Text", { text: word.pronunciation, tw: "text-[13px] text-text font-mono" }),
        speaker,
      ),
    );
  }

  if (word.senses?.length) {
    children.push(
      h(
        "Row",
        { tw: "w-full items-center justify-between gap-2" },
        h("Text", { text: tr("Senses"), tw: "text-[11px] font-semibold text-textMuted" }),
        // 没有音标行时，朗读按钮落在这一行，保证总能点到。
        word.pronunciation ? null : speaker,
      ),
    );
    for (const [index, sense] of word.senses.entries()) {
      children.push(
        h(
          "Column",
          { key: `sense-${index}`, tw: "w-full gap-1" },
          h(
            "Row",
            { tw: "items-start gap-2" },
            sense.pos
              ? h("Text", { text: sense.pos, tw: "text-[11px] font-semibold text-accent shrink-0" })
              : null,
            h("Text", {
              text: sense.definition,
              tw: "text-[13px] text-text leading-snug flex-1 min-w-0",
              wrap: true,
            }),
            sense.contextMatch
              ? h("Text", { text: tr("Matches context"), tw: "text-[11px] text-success shrink-0" })
              : null,
          ),
          sense.exampleSource || sense.exampleTarget
            ? h(
                "Column",
                { tw: "w-full gap-0.5 pl-2 border-l-2 border-border" },
                h("Text", {
                  text: `${tr("Example")} · ${sense.exampleSource}`,
                  tw: "text-[12px] text-textMuted leading-snug",
                  wrap: true,
                }),
                h("Text", {
                  text: sense.exampleTarget,
                  tw: "text-[12px] text-text leading-snug",
                  wrap: true,
                }),
              )
            : null,
        ),
      );
    }
  }

  // 字段还没流出来时不要渲染空卡片（会变成一块空白，比 loading 更差）。
  return children.length ? h("Column", { tw: "w-full gap-2" }, children) : null;
}
