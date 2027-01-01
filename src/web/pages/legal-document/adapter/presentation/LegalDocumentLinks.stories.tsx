import type { Meta, StoryObj } from "@storybook/react-vite";
import { LegalDocumentLinks } from "./LegalDocumentLinks";

const meta = { title: "LegalDocument/Links", component: LegalDocumentLinks } satisfies Meta<typeof LegalDocumentLinks>;
export default meta;

export const ThreeLinks: StoryObj<typeof meta> = {};
