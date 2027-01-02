import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Table, TableCell, TableHead, TableRow } from "./table";

describe("TableHead and TableCell", () => {
  it("keeps base classes and appends a passed className", () => {
    render(
      <Table>
        <tbody>
          <TableRow>
            <TableHead className="whitespace-nowrap">見出し</TableHead>
            <TableCell className="whitespace-nowrap">内容</TableCell>
          </TableRow>
        </tbody>
      </Table>,
    );

    expect([...screen.getByRole("columnheader").classList]).toEqual(["p-2", "font-medium", "whitespace-nowrap"]);
    expect([...screen.getByRole("cell").classList]).toEqual(["p-2", "whitespace-nowrap"]);
  });

  it("renders base classes when no className is passed", () => {
    render(
      <Table>
        <tbody>
          <TableRow>
            <TableHead>見出し</TableHead>
            <TableCell>内容</TableCell>
          </TableRow>
        </tbody>
      </Table>,
    );

    expect([...screen.getByRole("columnheader").classList]).toEqual(["p-2", "font-medium"]);
    expect([...screen.getByRole("cell").classList]).toEqual(["p-2"]);
  });
});

describe("Table compactOnNarrow", () => {
  it.each([
    { compactOnNarrow: true, expected: ["w-full", "text-left", "[&_th]:text-balance", "max-sm:[&_th]:px-1", "max-sm:[&_td]:px-1"] },
    { compactOnNarrow: false, expected: ["w-full", "text-left"] },
  ])("sets the narrow screen classes when compactOnNarrow is $compactOnNarrow", ({ compactOnNarrow, expected }) => {
    render(<Table compactOnNarrow={compactOnNarrow} />);

    expect([...screen.getByRole("table").classList]).toEqual(expected);
  });
});
