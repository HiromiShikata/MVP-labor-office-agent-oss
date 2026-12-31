import { describe, expect, it } from "vitest";
import { resolveDeploySettings } from "./deploy-settings";

describe("resolveDeploySettings", () => {
  it.each([
    {
      name: "uses production defaults when no input or variable is given",
      input: { tenantAuthEnabledInput: "", tenantAuthEnabledVariable: "", customRouteInput: "", customRouteVariable: "" },
      expected: { tenantAuthEnabled: false, customRoute: null },
    },
    {
      name: "lets the tenant auth input enable the variable setting",
      input: { tenantAuthEnabledInput: "true", tenantAuthEnabledVariable: "false", customRouteInput: "", customRouteVariable: "" },
      expected: { tenantAuthEnabled: true, customRoute: null },
    },
    {
      name: "lets the tenant auth input disable the variable setting",
      input: { tenantAuthEnabledInput: "false", tenantAuthEnabledVariable: "true", customRouteInput: "", customRouteVariable: "" },
      expected: { tenantAuthEnabled: false, customRoute: null },
    },
    {
      name: "lets the custom route input override the variable",
      input: { tenantAuthEnabledInput: "", tenantAuthEnabledVariable: "", customRouteInput: "input.example.com", customRouteVariable: "variable.example.com" },
      expected: { tenantAuthEnabled: false, customRoute: "input.example.com" },
    },
    {
      name: "uses variables when inputs are empty",
      input: { tenantAuthEnabledInput: "", tenantAuthEnabledVariable: "true", customRouteInput: "", customRouteVariable: "variable.example.com" },
      expected: { tenantAuthEnabled: true, customRoute: "variable.example.com" },
    },
  ])("$name", ({ input, expected }) => {
    expect(resolveDeploySettings(input)).toEqual(expected);
  });

  it.each(["TRUE", "yes", "1"])('rejects invalid tenant auth flag "%s"', (tenantAuthEnabledInput) => {
    expect(() =>
      resolveDeploySettings({
        tenantAuthEnabledInput,
        tenantAuthEnabledVariable: "",
        customRouteInput: "",
        customRouteVariable: "",
      }),
    ).toThrow(tenantAuthEnabledInput);
  });

  it.each(["app.example.com", "sub.domain.example.com"])('accepts hostname "%s"', (customRoute) => {
    expect(
      resolveDeploySettings({
        tenantAuthEnabledInput: "",
        tenantAuthEnabledVariable: "",
        customRouteInput: customRoute,
        customRouteVariable: "",
      }).customRoute,
    ).toBe(customRoute);
  });

  it.each(["https://x.example.com", "x.example.com/path", "x.example.com:8443", " x.example.com"])('rejects invalid hostname "%s"', (customRoute) => {
    expect(() =>
      resolveDeploySettings({
        tenantAuthEnabledInput: "",
        tenantAuthEnabledVariable: "",
        customRouteInput: customRoute,
        customRouteVariable: "",
      }),
    ).toThrow(customRoute);
  });
});
