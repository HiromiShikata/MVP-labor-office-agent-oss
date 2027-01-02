import { useState } from "react";
import { LoginView } from "./adapter/presentation/LoginView";
import { postLogin } from "./adapter/repository/postLogin";
import { destinationAfterLogin, loginFailureMessage } from "./domain/login";

export function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submit = async () => {
    setSubmitting(true);
    setErrorMessage(null);
    const result = await postLogin({ email, password });
    setSubmitting(false);
    if (result.outcome === "signed-in") {
      window.location.replace(destinationAfterLogin(result.role));
      return;
    }
    setPassword("");
    setErrorMessage(loginFailureMessage(result.outcome));
  };
  return (
    <LoginView
      email={email}
      password={password}
      errorMessage={errorMessage}
      submitting={submitting}
      onEmailChange={setEmail}
      onPasswordChange={setPassword}
      onSubmit={submit}
    />
  );
}
