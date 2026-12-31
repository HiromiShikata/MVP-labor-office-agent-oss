import { cleanup } from "@testing-library/react";
import { afterEach, expect } from "vitest";

expect.extend({
  toHaveAttribute(received: Element, attribute: string, expected: string) {
    const actual = received.getAttribute(attribute);
    return {
      pass: actual === expected,
      message: () => `expected ${attribute} to be ${expected}, received ${actual}`,
    };
  },
});

afterEach(() => {
  cleanup();
});
