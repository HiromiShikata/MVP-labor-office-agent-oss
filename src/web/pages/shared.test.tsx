import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Pagination } from "./shared";

describe("Pagination", () => {
  it.each([
    { total: 50, limit: 50, expectControl: false },
    { total: 51, limit: 50, expectControl: true },
  ])("renders controls only when total ($total) exceeds limit ($limit)", ({ total, limit, expectControl }) => {
    render(<Pagination offset={0} limit={limit} total={total} onChange={() => undefined} />);

    const hasControl = Boolean(screen.queryByRole("button", { name: "前へ" }) || screen.queryByRole("button", { name: "次へ" }));
    expect(hasControl).toBe(expectControl);
  });

  it("moves to the previous page when the current offset is nonzero", () => {
    const onChange = vi.fn();
    render(<Pagination offset={50} limit={50} total={101} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "前へ" }));
    expect(onChange).toHaveBeenCalledWith(0);
  });
});
