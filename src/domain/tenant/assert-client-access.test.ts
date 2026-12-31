import { describe, expect, it } from "vitest";
import { checkClientAccess } from "./assert-client-access";

describe("checkClientAccess", () => {
  const cases = [
    { name: "allows office access to any client", principal: { role: "office", clientId: null }, target: { clientId: "c2" }, expected: "allowed" },
    { name: "allows a client to access itself", principal: { role: "client", clientId: "c1" }, target: { clientId: "c1" }, expected: "allowed" },
    { name: "denies a client access to another client", principal: { role: "client", clientId: "c1" }, target: { clientId: "c2" }, expected: "denied" },
    { name: "denies a client with no client id", principal: { role: "client", clientId: null }, target: { clientId: "c1" }, expected: "denied" },
  ];

  it.each(cases)("$name", ({ principal, target, expected }) => {
    expect(checkClientAccess(principal, target)).toBe(expected);
  });
});
