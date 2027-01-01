import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Icon } from "../../../../components/ui/icon";
import { ConsultationListView } from "./ConsultationListView";

const callbacks = { onQueryChange: () => undefined, onOffsetChange: () => undefined };

describe("ConsultationListView", () => {
  it("forwards search and pagination events", () => {
    const onQueryChange = vi.fn();
    const onOffsetChange = vi.fn();
    render(
      <ConsultationListView
        {...callbacks}
        onQueryChange={onQueryChange}
        onOffsetChange={onOffsetChange}
        query=""
        offset={0}
        limit={50}
        total={51}
        records={[]}
      />,
    );
    fireEvent.change(screen.getByRole("textbox", { name: "検索" }), { target: { value: "年金" } });
    fireEvent.click(screen.getByRole("button", { name: "次へ" }));
    expect(onQueryChange).toHaveBeenCalledWith("年金");
    expect(onOffsetChange).toHaveBeenCalledWith(50);
  });
  it("renders distinct per-reason icons and keeps an unknown reason on the generic icon", () => {
    render(
      <ConsultationListView
        {...callbacks}
        query=""
        offset={0}
        limit={50}
        total={1}
        records={[
          {
            id: "consultation-reasons",
            clientId: "client-1",
            subject: "相談",
            status: "needs_review",
            createdAt: "2026-12-22T00:00:00Z",
            reasons: ["low_confidence", "insufficient_evidence", "missing_evidence", "contradiction", "forbidden_category", "unknown_reason"],
          },
        ]}
      />,
    );
    const paths = screen.getAllByTestId("reason-badge").map((badge) => badge.querySelector("path")?.getAttribute("d"));
    expect(new Set(paths.slice(0, 5)).size).toBe(5);
    const genericIcon = render(<Icon name="reason" />);
    expect(paths[5]).toBe(genericIcon.container.querySelector("path")?.getAttribute("d"));
  });

  it("renders ordered columns, status and reason badges, confidence, and Tokyo time", () => {
    render(
      <ConsultationListView
        {...callbacks}
        query=""
        offset={0}
        limit={50}
        total={1}
        records={[
          {
            id: "consultation-1",
            clientId: "client-1",
            clientName: "一般社団法人 架空協会",
            subject: "育児休業の取得要件",
            question: "育児休業を取得できる条件を確認したい",
            status: "pending",
            createdAt: "2027-01-15T07:48:00Z",
            reasons: ["low_confidence", "missing_evidence"],
            topic: "休暇",
            confidence: 0.78,
            evidenceCount: 1,
          },
          {
            id: "consultation-2",
            clientId: "client-2",
            subject: "年次有給休暇の付与日数",
            status: "auto_answered",
            createdAt: "2027-01-14T23:00:00Z",
          },
        ]}
      />,
    );

    expect(screen.getAllByRole("columnheader").map((header) => header.textContent)).toEqual(["受付日時", "顧問先 / 件名", "分類", "状態", "理由", "確信度"]);
    expect(screen.getByText("社労士の確認待ち")).toBeTruthy();
    expect(screen.getByText("AI が自動回答済み")).toBeTruthy();
    expect(screen.getByText("確認待ち").className.split(" ")).toContain("md:hidden");
    expect(screen.getByText("自動回答済み").className.split(" ")).toContain("md:hidden");
    expect(screen.getByText("休暇")).toBeTruthy();
    expect(screen.getAllByText("確信度が低い")).toHaveLength(2);
    expect(screen.getAllByText("根拠が 1 件")).toHaveLength(2);
    expect(screen.getAllByTestId("reason-badge")).toHaveLength(4);
    expect(screen.getAllByTestId("reason-badge").filter((badge) => !badge.closest("td")?.className.split(" ").includes("hidden"))).toHaveLength(2);
    expect(screen.getAllByTestId("reason-badge").filter((badge) => badge.closest("td")?.className.split(" ").includes("hidden"))).toHaveLength(2);
    expect(screen.getAllByTestId("reason-badge").find((badge) => badge.closest("td")?.className.split(" ").includes("hidden"))?.parentElement?.className).toBe(
      "flex flex-wrap gap-1",
    );
    for (const badge of screen.getAllByTestId("reason-badge")) expect(badge.querySelector("svg")).toBeTruthy();
    expect(screen.getByText("78%")).toBeTruthy();
    expect(screen.getByText("2027/01/15 16:48")).toBeTruthy();
    expect(screen.getAllByRole("cell").some((cell) => cell.textContent === "")).toBe(true);
    for (const badge of [screen.getByText("社労士の確認待ち"), screen.getByText("AI が自動回答済み")]) {
      expect(badge.closest("[data-testid]")).toBeTruthy();
      expect(badge.parentElement?.querySelector("svg")).toBeTruthy();
    }
  });

  it("keeps table headers and status badges on one line", () => {
    render(
      <ConsultationListView
        {...callbacks}
        query=""
        offset={0}
        limit={50}
        total={1}
        records={[{ id: "consultation-nowrap", clientId: "client-1", subject: "相談", status: "needs_review", createdAt: "2026-12-22T00:00:00Z" }]}
      />,
    );

    for (const header of screen.getAllByRole("columnheader")) expect(header.className.split(" ")).toContain("whitespace-nowrap");
    expect(screen.getByText("社労士の確認待ち").className.split(" ")).toContain("whitespace-nowrap");
  });

  it("uses the approved narrow table visibility classes", () => {
    render(
      <ConsultationListView
        {...callbacks}
        query=""
        offset={0}
        limit={50}
        total={1}
        records={[
          {
            id: "consultation-narrow",
            clientId: "client-1",
            clientName: "顧問先",
            subject: "相談",
            status: "needs_review",
            createdAt: "2026-12-22T00:00:00Z",
            reasons: ["low_confidence"],
          },
        ]}
      />,
    );

    for (const label of ["受付日時", "分類", "理由", "確信度"]) {
      expect(screen.getByRole("columnheader", { name: label }).className.split(" ")).toEqual(expect.arrayContaining(["hidden", "md:table-cell"]));
    }
  });

  it("does not render a reason badge when the record has no reasons", () => {
    render(
      <ConsultationListView
        {...callbacks}
        query=""
        offset={0}
        limit={50}
        total={1}
        records={[{ id: "consultation-3", clientId: "client-3", subject: "算定基礎届", status: "replied", createdAt: "2027-01-15T00:00:00Z" }]}
      />,
    );
    expect(screen.queryByTestId("reason-badge")).toBeNull();
  });
});
