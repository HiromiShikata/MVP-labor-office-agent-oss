import { describe, expect, it } from "vitest";
import { judgeConclusion } from "./judge-conclusion";

describe("judgeConclusion", () => {
  const cases = [
    {
      name: "accepts matching numbers and duration in a paraphrase",
      expectedConclusion: "有効です。月額10,000円を30日以内に届け出ます。",
      answerBody: "結論は有効で、10,000円を30日以内に申請します。",
      expected: true,
    },
    { name: "rejects a contradicting number", expectedConclusion: "有効です。月額10,000円です。", answerBody: "有効ですが月額9,000円です。", expected: false },
    { name: "rejects an opposite polarity", expectedConclusion: "申請は有効です。", answerBody: "申請は無効です。", expected: false },
    {
      name: "accepts a matching ratio and yes label",
      expectedConclusion: "対象です。比率は2:3で、はいです。",
      answerBody: "はい、対象で比率は2:3です。",
      expected: true,
    },
    { name: "rejects a missing key fact", expectedConclusion: "有効で、期間は3か月です。", answerBody: "有効です。", expected: false },
  ];

  it.each(cases)("$name", ({ expectedConclusion, answerBody, expected }) => {
    expect(judgeConclusion({ expectedConclusion, answerBody })).toBe(expected);
  });
});
