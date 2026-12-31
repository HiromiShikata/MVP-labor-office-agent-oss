import { describe, expect, it } from "vitest";
import { isBasicAuthorized } from "./basic-auth";

describe("isBasicAuthorized", () => {
  const encode = (value: string) => btoa(value);
  const cases = [
    {
      name: "accepts matching credentials",
      authorizationHeader: `Basic ${encode("user:pass")}`,
      expectedCredentials: { username: "user", password: "pass" },
      expected: true,
    },
    {
      name: "rejects a wrong password",
      authorizationHeader: `Basic ${encode("user:wrong")}`,
      expectedCredentials: { username: "user", password: "pass" },
      expected: false,
    },
    { name: "rejects a missing header", authorizationHeader: null, expectedCredentials: { username: "user", password: "pass" }, expected: false },
    {
      name: "rejects a non Basic scheme",
      authorizationHeader: `Bearer ${encode("user:pass")}`,
      expectedCredentials: { username: "user", password: "pass" },
      expected: false,
    },
    { name: "rejects malformed base64", authorizationHeader: "Basic !!!", expectedCredentials: { username: "user", password: "pass" }, expected: false },
    {
      name: "preserves colons in the password",
      authorizationHeader: `Basic ${encode("user:pa:ss")}`,
      expectedCredentials: { username: "user", password: "pa:ss" },
      expected: true,
    },
  ];

  it.each(cases)("$name", ({ authorizationHeader, expectedCredentials, expected }) => {
    expect(isBasicAuthorized(authorizationHeader, expectedCredentials)).toBe(expected);
  });
});
