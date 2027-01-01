import type { ReactNode } from "react";
import { useRef } from "react";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Skeleton } from "../components/ui/skeleton";
export function PageTitle({ children }: { children: ReactNode }) {
  const titleReference = useRef<HTMLHeadingElement>(null);
  return (
    <h1 ref={titleReference} className="mb-6 text-2xl font-semibold">
      {children}
    </h1>
  );
}
export function StateMessage({ state, children }: { state: "loading-state" | "empty-state" | "error-state"; children: ReactNode }) {
  const messageRef = useRef<HTMLDivElement>(null);
  return (
    <div ref={messageRef}>
      <Card data-testid={state} className="py-12 text-center">
        {state === "loading-state" ? <Skeleton className="mx-auto h-6 w-40" /> : children}
      </Card>
    </div>
  );
}
export function SearchBox({
  value,
  onChange,
  label = "検索",
  className = "mb-6",
  inputClassName = "mt-px",
}: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  className?: string;
  inputClassName?: string;
}) {
  const inputReference = useRef<HTMLInputElement>(null);
  return (
    <label className={`block ${className}`} htmlFor="list-search">
      {label}
      <Input
        ref={inputReference}
        id="list-search"
        aria-label={label}
        className={`block w-full max-w-sm ${inputClassName}`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}
export function Pagination({ offset, limit, total, onChange }: { offset: number; limit: number; total: number; onChange: (offset: number) => void }) {
  if (total <= limit) return null;
  return (
    <div className="mt-4 flex justify-end gap-2">
      <Button variant="outline" disabled={offset === 0} onClick={() => onChange(Math.max(0, offset - limit))}>
        前へ
      </Button>
      <Button variant="outline" disabled={offset + limit >= total} onClick={() => onChange(offset + limit)}>
        次へ
      </Button>
    </div>
  );
}
