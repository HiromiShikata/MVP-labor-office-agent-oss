import type { Meta, StoryObj } from "@storybook/react-vite";
import { LegalDocumentView } from "./LegalDocumentView";

const meta = { title: "LegalDocument/DocumentView", component: LegalDocumentView } satisfies Meta<typeof LegalDocumentView>;
export default meta;

const fictionalBlocks = [
  { kind: "heading" as const, level: 1 as const, text: "架空の規約" },
  { kind: "numberedItem" as const, number: "1.", text: "この規約は架空の本文です。" },
  { kind: "paragraph" as const, text: "表示の確認のための短い文です。" },
  {
    kind: "table" as const,
    header: {
      key: "header",
      cells: [
        { key: "0", text: "項目" },
        { key: "1", text: "内容" },
      ],
    },
    rows: [
      {
        key: "0",
        cells: [
          { key: "0", text: "例" },
          { key: "1", text: "架空" },
        ],
      },
      {
        key: "1",
        cells: [
          { key: "0", text: "期間" },
          { key: "1", text: "架空" },
        ],
      },
    ],
  },
];

export const Ready: StoryObj<typeof meta> = {
  args: {
    title: "利用規約",
    state: { kind: "ready", name: "架空の版", effectiveDate: "2027年1月1日", blocks: fictionalBlocks },
  },
};

export const NotPublished: StoryObj<typeof meta> = {
  args: { title: "利用規約", state: { kind: "not-published" } },
};

export const Failed: StoryObj<typeof meta> = {
  args: { title: "利用規約", state: { kind: "failed" } },
};

export const Loading: StoryObj<typeof meta> = {
  args: { title: "利用規約", state: { kind: "loading" } },
};
