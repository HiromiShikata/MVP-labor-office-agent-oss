import type { Meta, StoryObj } from "@storybook/react-vite";
import { PageTitle, SearchBox, StateMessage } from "./shared";

const meta = { title: "Pages/Shared", component: PageTitle } satisfies Meta<typeof PageTitle>;
export default meta;
export const Title: StoryObj<typeof meta> = { args: { children: "相談" } };
export const Loading: StoryObj<typeof meta> = { args: { children: "読み込み中" }, render: () => <StateMessage state="loading-state">読み込み中</StateMessage> };
export const Search: StoryObj<typeof meta> = { args: { children: "検索" }, render: () => <SearchBox value="" onChange={() => undefined} /> };
