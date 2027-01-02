import { PageTitle, StateMessage } from "./shared";

export function ForbiddenPage() {
  return (
    <>
      <PageTitle>権限がありません</PageTitle>
      <StateMessage state="error-state">この画面を開く権限がありません</StateMessage>
    </>
  );
}
