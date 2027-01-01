import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useEvidenceList } from "./useEvidenceList";

describe("useEvidenceList", () => {
  it("falls back to law evidence and loads a selected detail", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname === "/api/evidence/evidence-1")
        return new Response(JSON.stringify({ evidence: { id: "evidence-1", title: "労働基準法", locator: "第1条", sourceUrl: "url", body: "本文" } }));
      if (url.searchParams.has("kind"))
        return new Response(
          JSON.stringify({ evidence: [{ id: "evidence-1", title: "労働基準法", locator: "第1条", sourceUrl: "url", body: "本文" }], total: 1 }),
        );
      throw new Error("all evidence unavailable");
    });
    vi.stubGlobal("fetch", fetchMock);
    const { result, rerender } = renderHook(({ selected }: { selected: string | null }) => useEvidenceList("", 0, selected), {
      initialProps: { selected: null as string | null },
    });
    await waitFor(() => expect(result.current.records).toHaveLength(1));
    rerender({ selected: "evidence-1" });
    await waitFor(() => expect(result.current.detail?.id).toBe("evidence-1"));
    expect(result.current.records).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
