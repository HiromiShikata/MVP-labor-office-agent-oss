import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { GrantCandidateListView } from "./GrantCandidateListView";

describe("GrantCandidateListView", () => {
  it("shows the candidate table on the 候補 tab even when empty and switches to grant courses", () => {
    render(
      <GrantCandidateListView
        records={[]}
        courses={[{ id: "course-1", name: "両立支援等助成金", sourceUrl: "/courses/course-1" }]}
        onGenerate={() => undefined}
      />,
    );

    expect(screen.getByRole("tab", { name: "候補" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "コース" })).toBeTruthy();
    expect(screen.getAllByRole("columnheader").map((header) => header.textContent)).toEqual(["顧問先 / 助成金", "顧問先の事実", "未確認の要件 (件)"]);
    expect(screen.queryByRole("textbox", { name: "検索" })).toBeNull();
    expect(screen.queryByRole("button", { name: "候補を作成" })).toBeNull();

    fireEvent.click(screen.getByRole("tab", { name: "コース" }));

    expect(screen.getByText("両立支援等助成金")).toBeTruthy();
    expect(screen.queryByRole("columnheader", { name: "顧問先 / 助成金" })).toBeNull();
  });

  it("reports course search and tab clicks to the owner", () => {
    const onQueryChange = vi.fn();
    const onTabChange = vi.fn();
    render(<GrantCandidateListView records={[]} courses={[]} onGenerate={() => undefined} onQueryChange={onQueryChange} onTabChange={onTabChange} />);
    fireEvent.click(screen.getByRole("tab", { name: "コース" }));
    fireEvent.change(screen.getByRole("textbox", { name: "検索" }), { target: { value: "育児" } });
    expect(onTabChange).toHaveBeenCalledWith("courses");
    expect(onQueryChange).toHaveBeenCalledWith("育児");
  });
});
