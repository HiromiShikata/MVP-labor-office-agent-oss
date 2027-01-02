import type { Meta, StoryObj } from "@storybook/react-vite";
import { SettingsView } from "./SettingsView";

const meta = { component: SettingsView, title: "Pages/ManageSettings/SettingsView" } satisfies Meta<typeof SettingsView>;
export default meta;
type Story = StoryObj<typeof meta>;
const form = { officeName: "架空事務所株式会社", notificationEmail: "", consultationAutoAnswer: "unset" as const };
const handlers = { onChange: () => undefined, onSave: () => undefined };
export const Default: Story = { args: { form, loading: false, failed: false, errorMessage: null, ...handlers } };
export const Loading: Story = { args: { form: null, loading: true, failed: false, errorMessage: null, ...handlers } };
export const Failed: Story = { args: { form: null, loading: false, failed: true, errorMessage: null, ...handlers } };
export const SaveError: Story = { args: { form, loading: false, failed: false, errorMessage: "通知先メールアドレスの形式が正しくありません", ...handlers } };
