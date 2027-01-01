import { describe, expect, it } from "vitest";
import { type LegalDocumentTableRow, legalDocumentKindOfPath, parseLegalDocumentBody } from "./legal-document";

const row = (key: string, texts: string[]): LegalDocumentTableRow => ({
  key,
  cells: texts.map((text, index) => ({ key: String(index), text })),
});

describe("legalDocumentKindOfPath", () => {
  it.each([
    ["/legal/terms", "terms-of-service"],
    ["/legal/privacy", "privacy-policy"],
    ["/legal/specified-commercial-transactions", "specified-commercial-transactions"],
    ["/legal/unknown", null],
    ["/legal/terms/", null],
    ["/", null],
    ["/constructor", null],
  ])("maps %s to %s", (pathname, expected) => {
    expect(legalDocumentKindOfPath(pathname)).toBe(expected);
  });
});

describe("parseLegalDocumentBody", () => {
  it.each([
    ["empty body", "", []],
    [
      "headings of three levels",
      "# 見出し\n## 中見出し\n### 小見出し",
      [
        { kind: "heading", level: 1, text: "見出し" },
        { kind: "heading", level: 2, text: "中見出し" },
        { kind: "heading", level: 3, text: "小見出し" },
      ],
    ],
    [
      "numbered items keep their number and text",
      "1. 目的\n2）範囲",
      [
        { kind: "numberedItem", number: "1.", text: "目的" },
        { kind: "numberedItem", number: "2.", text: "範囲" },
      ],
    ],
    [
      "a table drops the separator row and takes the first row as header",
      "| 項目 | 内容 |\n|---|:---:|\n| 価格 | 無料 |\n| 支払い | カード |",
      [
        {
          kind: "table",
          header: row("header", ["項目", "内容"]),
          rows: [row("0", ["価格", "無料"]), row("1", ["支払い", "カード"])],
        },
      ],
    ],
    [
      "a blank line ends a table and a later table row starts a new one",
      "| a | b |\n|---|---|\n| 1 | 2 |\n\n| c |\n|---|\n| 3 |",
      [
        { kind: "table", header: row("header", ["a", "b"]), rows: [row("0", ["1", "2"])] },
        { kind: "table", header: row("header", ["c"]), rows: [row("0", ["3"])] },
      ],
    ],
    ["markup in the body stays plain text", "<img src=x onerror=alert(1)>", [{ kind: "paragraph", text: "<img src=x onerror=alert(1)>" }]],
    [
      "CRLF line endings and surrounding spaces are ignored",
      "  # 題名  \r\n\r\n  本文  ",
      [
        { kind: "heading", level: 1, text: "題名" },
        { kind: "paragraph", text: "本文" },
      ],
    ],
  ])("%s", (_name, body, expected) => {
    expect(parseLegalDocumentBody(body)).toEqual(expected);
  });
});
