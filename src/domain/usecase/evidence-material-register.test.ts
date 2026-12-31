import { describe, expect, it } from "vitest";
import type { EvidenceMaterialRecord, EvidenceMaterialRepository } from "./adapter-interface/repository/evidence-material-repository";
import { evidenceMaterialRegister, parseEvidenceMaterialInput } from "./evidence-material-register";

const validInput = {
  clientId: "client-a",
  title: "就業規則",
  body: "第1条 テストの本文",
  locator: "第1条",
  sourceUrl: "https://example.com/rules",
  sourceVersion: "2026-12-01",
};

describe("parseEvidenceMaterialInput", () => {
  it.each([
    { name: "a complete body", raw: validInput, expected: validInput },
    {
      name: "an omitted client and locator, which mean tenant-wide and no locator",
      raw: { title: "就業規則", body: "本文", sourceUrl: "https://example.com/rules", sourceVersion: "2026-12-01" },
      expected: { clientId: null, title: "就業規則", body: "本文", locator: null, sourceUrl: "https://example.com/rules", sourceVersion: "2026-12-01" },
    },
    {
      name: "null client and locator values",
      raw: { ...validInput, clientId: null, locator: null },
      expected: { ...validInput, clientId: null, locator: null },
    },
    { name: "a body that is not an object", raw: "text", expected: null },
    { name: "an array", raw: [], expected: null },
    { name: "a blank title", raw: { ...validInput, title: "  " }, expected: null },
    { name: "a title over 200 characters", raw: { ...validInput, title: "あ".repeat(201) }, expected: null },
    { name: "a source that is not https", raw: { ...validInput, sourceUrl: "http://example.com/rules" }, expected: null },
    { name: "a source that is not a URL", raw: { ...validInput, sourceUrl: "not a url" }, expected: null },
    { name: "a blank source version", raw: { ...validInput, sourceVersion: "" }, expected: null },
    { name: "a client id that is not text", raw: { ...validInput, clientId: 1 }, expected: null },
    { name: "a locator that is not text", raw: { ...validInput, locator: 3 }, expected: null },
    { name: "a locator blank after trimming", raw: { ...validInput, locator: "   " }, expected: null },
    { name: "a locator over 200 characters", raw: { ...validInput, locator: "あ".repeat(201) }, expected: null },
  ])("parses $name", ({ raw, expected }) => {
    expect(parseEvidenceMaterialInput(raw)).toEqual(expected);
  });
});

describe("evidenceMaterialRegister", () => {
  it("stores the record with the tenant, the registrant and the registration time", async () => {
    const inserted: EvidenceMaterialRecord[] = [];
    const repository: EvidenceMaterialRepository = {
      insert: async (record) => {
        inserted.push(record);
      },
    };
    const record = await evidenceMaterialRegister(
      { ...validInput, tenantId: "tenant-a", registeredBy: "owner-a" },
      { repository, createId: () => "evidence-1", timestamp: "2026-12-28T01:00:00.000Z" },
    );
    expect(record).toEqual({
      id: "evidence-1",
      tenantId: "tenant-a",
      clientId: "client-a",
      title: "就業規則",
      body: "第1条 テストの本文",
      locator: "第1条",
      sourceUrl: "https://example.com/rules",
      sourceVersion: "2026-12-01",
      registeredBy: "owner-a",
      registeredAt: "2026-12-28T01:00:00.000Z",
    });
    expect(inserted).toEqual([record]);
  });
});
