import type { ReactNode } from "react";
import { Button } from "./button";

type ModalDialogProperties = { title: string; children: ReactNode; onClose: () => void };
export function ModalDialog({ title, children, onClose }: ModalDialogProperties) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="max-h-[90vh] w-full max-w-[560px] overflow-y-auto rounded-[var(--radius)] bg-white p-6 shadow-lg"
      >
        <header className="mb-5 flex items-center justify-between gap-4">
          <h2 className="text-xl font-semibold">{title}</h2>
          <Button className="shrink-0 whitespace-nowrap" variant="outline" type="button" onClick={onClose}>
            閉じる
          </Button>
        </header>
        {children}
      </section>
    </div>
  );
}
