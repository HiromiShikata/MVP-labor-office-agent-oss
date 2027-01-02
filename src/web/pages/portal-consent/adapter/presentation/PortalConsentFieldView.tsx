export function PortalConsentFieldView({
  notice,
}: {
  notice: { purpose: string; answerReview: string; processing: string; retention: string; consent: string } | null;
}) {
  if (!notice) return null;
  return (
    <div className="mt-3">
      <div className="rounded-lg border border-slate-300 bg-slate-50 p-3 text-sm">
        <p>{notice.purpose}</p>
        <p className="mt-1">{notice.answerReview}</p>
        <p className="mt-1">{notice.processing}</p>
        <p className="mt-1">{notice.retention}</p>
        <p className="mt-1">{notice.consent}</p>
      </div>
      <label className="mt-3 flex items-center gap-2">
        <input name="consent" type="checkbox" aria-label="利用目的への同意" />
        利用目的と保存期間に同意する
      </label>
    </div>
  );
}
