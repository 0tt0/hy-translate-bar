// 查词卡片：音标、词性、释义、例句。

import { h, iconButton } from "./node.js";
import { ICON } from "../icons.js";
import { state } from "../state.js";
import { speak } from "../speech.js";
import { tr } from "../i18n.js";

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

export const hasWordDetails = (word) => !!(word?.pronunciation || word?.senses?.length);

export function wordCard(word, langCode, showTitle) {
  // 查词信封尚未流出有效字段时保留加载态。
  if (!hasWordDetails(word)) return null;
  return h(
    "Column",
    { tw: "w-full gap-3" },
    h(
      "Row",
      { tw: "w-full items-center gap-2 flex-wrap" },
      showTitle ? h("Text", { text: state.source, tw: "text-[24px] font-serif font-semibold text-text", wrap: true }) : null,
      word.pronunciation
        ? h("Text", {
            text: word.pronunciation,
            tooltip: tr("Pronunciation"),
            tw: "text-[14px] text-textMuted",
            wrap: true,
          })
        : null,
      speakButton(langCode),
    ),
    (word.senses || []).map((sense, index) =>
      h(
        "Column",
        { key: `sense-${index}`, tw: "w-full gap-2" },
        h(
          "Row",
          { tw: "w-full items-start gap-2" },
          sense.pos
            ? h("Text", { text: sense.pos, tw: "text-[13px] italic font-medium text-textMuted shrink-0" })
            : null,
          h("Text", {
            text: sense.definition,
            tw: "text-[15px] text-text leading-normal flex-1 min-w-0",
            wrap: true,
          }),
          sense.contextMatch
            ? h("Text", { text: tr("Matches context"), tw: "text-[11px] text-textMuted shrink-0" })
            : null,
        ),
        sense.exampleSource || sense.exampleTarget
          ? h(
              "Column",
              { tw: "w-full gap-1 pl-3 border-l-2 border-text/35" },
              sense.exampleSource
                ? h("Text", {
                    text: sense.exampleSource,
                    tw: "text-[15px] font-serif text-text leading-snug",
                    wrap: true,
                  })
                : null,
              sense.exampleTarget
                ? h("Text", {
                    text: sense.exampleTarget,
                    tw: "text-[14px] text-textMuted leading-snug",
                    wrap: true,
                  })
                : null,
            )
          : null,
      ),
    ),
  );
}
