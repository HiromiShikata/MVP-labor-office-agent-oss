import type { Meta, StoryObj } from "@storybook/react-vite";
import { LoginView } from "./LoginView";

const meta = { component: LoginView, title: "Pages/Login/LoginView" } satisfies Meta<typeof LoginView>;
export default meta;
type Story = StoryObj<typeof meta>;
const handlers = { onEmailChange: () => undefined, onPasswordChange: () => undefined, onSubmit: () => undefined };
export const Default: Story = { args: { email: "", password: "", errorMessage: null, submitting: false, ...handlers } };
export const Failed: Story = {
  args: {
    email: "user@example.com",
    password: "",
    errorMessage: "メールアドレスかパスワードが正しくありません",
    submitting: false,
    ...handlers,
  },
};
