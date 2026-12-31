import { describe, expect, it } from "vitest";
import { articleExcerpt } from "./article-excerpt";

describe("articleExcerpt", () => {
  it.each([
    {
      name: "keeps only the first sentence when more non-proviso sentences follow",
      body: "第一文です。第二文です。第三文です。",
      expected: "第一文です。…",
    },
    {
      name: "keeps only the first sentence when the second sentence is non-proviso",
      body: "第一文です。第二文です。",
      expected: "第一文です。…",
    },
    {
      name: "marks the only sentence as an excerpt",
      body: "第一文です。",
      expected: "第一文です。…",
    },
    {
      name: "keeps the second sentence when the third sentence is a proviso",
      body: "第一文です。第二文です。但し第三文です。",
      expected: "第一文です。第二文です。…",
    },
    {
      name: "keeps the second sentence before a hiragana proviso",
      body: "第一文です。第二文です。ただし第三文です。",
      expected: "第一文です。第二文です。…",
    },
    {
      name: "marks a proviso omitted after the first sentence",
      body: "第一文です。ただし第二文です。",
      expected: "第一文です。…",
    },
    {
      name: "does not end the sentence at a period inside Japanese parentheses",
      body: "第一文（括弧内の文。続き）。第二文。",
      expected: "第一文（括弧内の文。続き）。…",
    },
    {
      name: "does not end the sentence at a period inside ASCII parentheses",
      body: "第一文(括弧内の文。続き)。第二文。",
      expected: "第一文(括弧内の文。続き)。…",
    },
    {
      name: "does not end the sentence at a period inside corner brackets",
      body: "第一文「括弧内の文。続き」。第二文。",
      expected: "第一文「括弧内の文。続き」。…",
    },
    {
      name: "does not end the sentence at a period inside double corner brackets",
      body: "第一文『括弧内の文。続き』。第二文。",
      expected: "第一文『括弧内の文。続き』。…",
    },
    {
      name: "does not end the sentence at a period inside nested brackets",
      body: "労働者（前条（次項を含む。）の者を除く。）に与える。次の文。",
      expected: "労働者（前条（次項を含む。）の者を除く。）に与える。…",
    },
    {
      name: "appends an ellipsis when the body has no sentence period",
      body: "句点のない本文",
      expected: "句点のない本文…",
    },
    {
      name: "appends an ellipsis when the body is empty",
      body: "",
      expected: "…",
    },
  ])("$name", ({ body, expected }) => {
    expect(articleExcerpt(body)).toBe(expected);
  });

  it("keeps the parenthetical in the excerpt of 雇用保険法施行規則 第6条", () => {
    const body =
      "事業主は、法第七条の規定により、その雇用する労働者が当該事業主の行う適用事業に係る被保険者となつたことについて、当該事実のあつた日の属する月の翌月十日までに、雇用保険被保険者資格取得届（当該被保険者の氏名、個人番号（行政手続における特定の個人を識別するための番号の利用等に関する法律（平成二十五年法律第二十七号）第二条第五項に規定する個人番号をいう。以下同じ。）、性別、生年月日、一週間の所定労働時間、被保険者番号（直近に交付された第十条第一項の雇用保険被保険者証（同項を除き、以下「被保険者証」という。）に記載されている被保険者番号をいう。以下同じ。）（過去に被保険者となつたことがある者に限る。）その他の職業安定局長が定める事項を記載した届書をいう。以下「資格取得届」という。）をその事業所の所在地を管轄する公共職業安定所の長に提出しなければならない。";
    const excerpt = articleExcerpt(body);

    expect(excerpt).toContain("（過去に被保険者となつたことがある者に限る。）");
    expect(excerpt).toBe(`${body}…`);
  });
});
