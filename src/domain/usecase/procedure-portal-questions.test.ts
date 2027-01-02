import { describe, expect, it, vi } from "vitest";
import { CURRENT_NOTICE_VERSION } from "../consent/notice-version";
import { procedureCreateFromEmployeeEvent } from "./procedure-create-from-employee-event";

describe("client portal join questions", () => {
  it("asks for the applicable insurance and does not ask for the prefecture or age", async () => {
    const repository = {
      createEmployee: vi.fn(),
      createProcedure: vi.fn(),
      createEmployeeEvent: vi.fn(),
      createDeadline: vi.fn(),
      createDraft: vi.fn(),
      createQuestion: vi.fn(),
      findClientPrefecture: vi.fn().mockResolvedValue("千葉県"),
    };
    await procedureCreateFromEmployeeEvent(
      { clientId: "client-1", kind: "join", employee: { displayName: "山田太郎", birthDate: "1981-08-15" } },
      {
        repository: repository as never,
        consent: {
          findLatest: vi.fn().mockResolvedValue({ clientId: "client-1", noticeVersion: CURRENT_NOTICE_VERSION, consentedBy: "c", consentedAt: "now" }),
          save: vi.fn(),
        },
        createId: vi.fn().mockReturnValue("id"),
        timestamp: vi.fn().mockReturnValue("now"),
        requesterRole: "client",
      },
    );
    const asked = repository.createQuestion.mock.calls.map(([question]) => question.fieldKey);
    expect(asked).toContain("applicableInsurance");
    expect(asked).not.toContain("prefecture");
    expect(asked).not.toContain("ageYears");
  });

  it("never asks for the prefecture or age, which come from the client and the birth date, on the office path", async () => {
    const repository = {
      createEmployee: vi.fn(),
      createProcedure: vi.fn(),
      createEmployeeEvent: vi.fn(),
      createDeadline: vi.fn(),
      createDraft: vi.fn(),
      createQuestion: vi.fn(),
      findClientPrefecture: vi.fn().mockResolvedValue("千葉県"),
    };
    await procedureCreateFromEmployeeEvent(
      { clientId: "client-1", kind: "join", employee: { displayName: "山田太郎", birthDate: "1981-08-15" } },
      {
        repository: repository as never,
        consent: {
          findLatest: vi.fn().mockResolvedValue({ clientId: "client-1", noticeVersion: CURRENT_NOTICE_VERSION, consentedBy: "c", consentedAt: "now" }),
          save: vi.fn(),
        },
        createId: vi.fn().mockReturnValue("id"),
        timestamp: vi.fn().mockReturnValue("now"),
      },
    );
    const asked = repository.createQuestion.mock.calls.map(([question]) => question.fieldKey);
    expect(asked).toContain("applicableInsurance");
    expect(asked).not.toContain("prefecture");
    expect(asked).not.toContain("ageYears");
  });

  it("does not ask for a supplied birth date when the hire date is missing", async () => {
    const repository = {
      createEmployee: vi.fn(),
      createProcedure: vi.fn(),
      createEmployeeEvent: vi.fn(),
      createDeadline: vi.fn(),
      createDraft: vi.fn(),
      createQuestion: vi.fn(),
      findClientPrefecture: vi.fn().mockResolvedValue("Test Prefecture"),
    };
    await procedureCreateFromEmployeeEvent(
      { clientId: "Test Client", kind: "join", employee: { displayName: "Test Employee", birthDate: "2000-01-01" } },
      {
        repository: repository as never,
        consent: {
          findLatest: vi
            .fn()
            .mockResolvedValue({ clientId: "Test Client", noticeVersion: CURRENT_NOTICE_VERSION, consentedBy: "Test Client", consentedAt: "now" }),
          save: vi.fn(),
        },
        createId: vi.fn().mockReturnValue("id"),
        timestamp: vi.fn().mockReturnValue("now"),
        requesterRole: "client",
      },
    );
    const asked = repository.createQuestion.mock.calls.map(([question]) => question.fieldKey);
    expect(asked).not.toContain("birthDate");
  });

  it("asks for the birth date when it falls after the hire date", async () => {
    const repository = {
      createEmployee: vi.fn(),
      createProcedure: vi.fn(),
      createEmployeeEvent: vi.fn(),
      createDeadline: vi.fn(),
      createDraft: vi.fn(),
      createQuestion: vi.fn(),
      findClientPrefecture: vi.fn().mockResolvedValue("Test Prefecture"),
    };
    await procedureCreateFromEmployeeEvent(
      {
        clientId: "Test Client",
        kind: "join",
        employee: {
          displayName: "Test Employee",
          birthDate: "2000-06-01",
          hiredOn: "2000-01-01",
          address: "Test Address",
          employmentType: "Test Employment Type",
          monthlyPayYen: 300000,
          applicableInsurance: "健康保険・厚生年金保険",
        },
      },
      {
        repository: repository as never,
        consent: {
          findLatest: vi
            .fn()
            .mockResolvedValue({ clientId: "Test Client", noticeVersion: CURRENT_NOTICE_VERSION, consentedBy: "Test Client", consentedAt: "now" }),
          save: vi.fn(),
        },
        createId: vi.fn().mockReturnValue("id"),
        timestamp: vi.fn().mockReturnValue("now"),
        requesterRole: "client",
      },
    );
    const question = repository.createQuestion.mock.calls.find(([createdQuestion]) => createdQuestion.fieldKey === "birthDate")?.[0];
    expect(question).toMatchObject({ fieldKey: "birthDate", answer: null });
  });
});
