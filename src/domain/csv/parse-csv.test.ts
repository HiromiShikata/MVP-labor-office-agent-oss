import { describe, expect, it } from "vitest";
import { parseCsv } from "./parse-csv";

describe("parseCsv", () => {
  it.each([
    ["empty input returns no records", "", []],
    ["a single field without a newline", "abc", [["abc"]]],
    [
      "LF separated records",
      "a,b\n1,2",
      [
        ["a", "b"],
        ["1", "2"],
      ],
    ],
    [
      "CRLF separated records",
      "a,b\r\n1,2",
      [
        ["a", "b"],
        ["1", "2"],
      ],
    ],
    [
      "a trailing LF does not add an empty record",
      "a,b\n1,2\n",
      [
        ["a", "b"],
        ["1", "2"],
      ],
    ],
    [
      "a trailing CRLF does not add an empty record",
      "a,b\r\n1,2\r\n",
      [
        ["a", "b"],
        ["1", "2"],
      ],
    ],
    ["empty fields between commas are empty strings", "a,,c", [["a", "", "c"]]],
    ["a trailing comma yields a final empty field", "a,", [["a", ""]]],
    ["a quoted empty field is an empty string", '"",x', [["", "x"]]],
    ["a comma inside quotes is data", '"Doe, Jane",x', [["Doe, Jane", "x"]]],
    ["a LF inside quotes is data and does not split the record", '"a\nb",c', [["a\nb", "c"]]],
    ["a doubled quote inside quotes is one quote character", '"say ""hi""",x', [['say "hi"', "x"]]],
    ["a quoted field followed by a record separator", '"a,b"\n1,2', [["a,b"], ["1", "2"]]],
  ])("%s", (_label, input, expected) => {
    expect(parseCsv(input)).toEqual(expected);
  });
});
