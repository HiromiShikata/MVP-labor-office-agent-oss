import "vitest";

declare module "vitest" {
  interface Assertion<T = unknown> {
    toHaveAttribute(attribute: string, expected: string): T;
  }
  interface AsymmetricMatchersContaining {
    toHaveAttribute(attribute: string, expected: string): unknown;
  }
}
