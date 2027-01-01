import type { Meta, StoryObj } from "@storybook/react-vite";
import { ClientListView } from "./ClientListView";

const meta = { title: "Pages/ClientListView", component: ClientListView } satisfies Meta<typeof ClientListView>;
export default meta;
const base = {
  records: [],
  query: "",
  onQueryChange: () => undefined,
  offset: 0,
  limit: 50,
  total: 0,
  onOffsetChange: () => undefined,
  onRegister: async () => undefined,
};
export const Empty: StoryObj<typeof meta> = { args: { ...base, showRegistration: false } };
export const WithRegistrationForm: StoryObj<typeof meta> = { args: { ...base, showRegistration: true } };
