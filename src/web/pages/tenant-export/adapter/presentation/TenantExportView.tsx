import { Button } from "../../../../components/ui/button";
import { Card } from "../../../../components/ui/card";
import { StateMessage } from "../../../shared";
import type { TenantExportPhase } from "../../domain/types";

const phaseMessages: Partial<Record<TenantExportPhase, { role: "status" | "alert"; text: string }>> = {
  exporting: { role: "status", text: "データを取り出しています" },
  saved: { role: "status", text: "ファイルの保存を始めました。ブラウザのダウンロードの場所を確かめてください" },
  unavailable: { role: "alert", text: "データを取り出せません。契約が続いているか、契約終了から 90 日を過ぎています" },
  forbidden: { role: "alert", text: "データを取り出せるのは Owner だけです" },
  "not-found": { role: "alert", text: "事務所が見つからないため、データを取り出せません" },
  failed: { role: "alert", text: "データを取り出せませんでした。時間をおいてから、もう一度お試しください" },
};

export function TenantExportView({ phase, onExport }: { phase: TenantExportPhase; onExport: () => void }) {
  const message = phaseMessages[phase];
  return (
    <div className="flex flex-col gap-6">
      <Card className="flex flex-col gap-3 p-4 md:p-6">
        <h2 className="text-base font-semibold">取り出せる時期</h2>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          <li>契約が続いている間は、データを取り出せません</li>
          <li>契約が終わると、契約終了から 90 日の間だけ取り出せます</li>
          <li>契約終了から 90 日を過ぎると、監査ログを含む事務所のデータは毎日の処理で削除されます</li>
        </ul>
      </Card>
      <Card className="flex flex-col gap-4 p-4 md:p-6">
        <h2 className="text-base font-semibold">事務所のデータ</h2>
        <p className="text-sm">取り出すファイルは JSON 形式で、事務所の顧問先、相談、手続き、利用者、監査ログを含みます。</p>
        <div>
          <Button disabled={phase === "exporting"} onClick={onExport}>
            データを取り出す
          </Button>
        </div>
        {message ? (
          <p role={message.role} className={message.role === "alert" ? "text-sm text-[var(--color-destructive)]" : "text-sm"}>
            {message.text}
          </p>
        ) : null}
      </Card>
    </div>
  );
}

export function TenantExportForbiddenView() {
  return <StateMessage state="empty-state">この画面は Owner だけが見られます</StateMessage>;
}
