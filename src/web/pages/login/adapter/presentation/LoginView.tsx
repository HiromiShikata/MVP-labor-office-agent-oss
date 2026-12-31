import { Button } from "../../../../components/ui/button";
import { Icon } from "../../../../components/ui/icon";
import { Input } from "../../../../components/ui/input";

type LoginViewProperties = {
  email: string;
  password: string;
  errorMessage: string | null;
  submitting: boolean;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onSubmit: () => void;
};
export function LoginView({ email, password, errorMessage, submitting, onEmailChange, onPasswordChange, onSubmit }: LoginViewProperties) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--color-background)] p-4">
      <form
        aria-label="ログイン"
        className="w-full max-w-sm rounded-[var(--radius)] border border-slate-200 bg-white shadow-sm"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4 font-semibold">
          <Icon name="clients" />
          労務アシスト
        </div>
        <div className="space-y-4 p-5">
          <h1 className="text-xl font-bold">ログイン</h1>
          <div className="block text-sm">
            <label htmlFor="login-email">メールアドレス</label>
            <Input
              id="login-email"
              className="mt-1 block w-full"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => onEmailChange(event.target.value)}
            />
          </div>
          <div className="block text-sm">
            <label htmlFor="login-password">パスワード</label>
            <Input
              id="login-password"
              className="mt-1 block w-full"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => onPasswordChange(event.target.value)}
            />
          </div>
          {errorMessage ? (
            <p role="alert" className="rounded-[var(--radius)] bg-red-50 p-3 text-sm text-[var(--color-destructive)]">
              {errorMessage}
            </p>
          ) : null}
          <Button className="w-full" type="submit" disabled={submitting}>
            ログイン
          </Button>
        </div>
      </form>
    </div>
  );
}
