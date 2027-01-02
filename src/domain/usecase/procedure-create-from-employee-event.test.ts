import { describe, expect, it, vi } from "vitest";
import { procedureCreateFromEmployeeEvent } from "./procedure-create-from-employee-event";

const consentedAt = (noticeVersion: string) => ({
  findLatest: vi.fn().mockResolvedValue({ clientId: "client-1", noticeVersion, consentedBy: "client-1", consentedAt: "now" }),
  save: vi.fn(),
});

const fakeRepository = (overrides: Record<string, unknown> = {}) =>
  ({
    createEmployee: vi.fn(),
    findEmployee: vi.fn(),
    markEmployeeLeft: vi.fn(),
    createProcedure: vi.fn(),
    createEmployeeEvent: vi.fn(),
    createDeadline: vi.fn(),
    createDraft: vi.fn(),
    createQuestion: vi.fn(),
    find: vi.fn(),
    findDeadline: vi.fn().mockResolvedValue(null),
    resumeEmployeeEvent: vi.fn().mockResolvedValue(true),
    ...overrides,
  }) as Record<string, ReturnType<typeof vi.fn>>;

const ports = (repository: Record<string, ReturnType<typeof vi.fn>>) => ({
  repository: repository as never,
  consent: consentedAt("v3"),
  createId: vi.fn().mockReturnValue("id"),
  timestamp: vi.fn().mockReturnValue("now"),
  noticeVersion: "v3",
});

describe("procedureCreateFromEmployeeEvent", () => {
  it.each([
    { noticeVersion: "v1", expected: "consent_required" },
    { noticeVersion: "v2", expected: "consent_required" },
    { noticeVersion: "v3", expected: "collecting_info" },
  ])("handles consent version $noticeVersion", async ({ noticeVersion, expected }) => {
    const result = await procedureCreateFromEmployeeEvent(
      { clientId: "client-1", kind: "join", employee: {} },
      {
        repository: { createEmployee: vi.fn(), createProcedure: vi.fn(), createEmployeeEvent: vi.fn(), createDeadline: vi.fn(), createDraft: vi.fn() } as never,
        consent: { findLatest: vi.fn().mockResolvedValue({ clientId: "client-1", noticeVersion, consentedBy: "client-1", consentedAt: "now" }), save: vi.fn() },
        createId: vi.fn().mockReturnValue("id"),
        timestamp: vi.fn().mockReturnValue("now"),
        noticeVersion: "v3",
      },
    );
    expect(result.outcome).toBe(expected);
  });

  describe("leave", () => {
    it.each([
      { employee: { applicableInsurance: "健康保険・厚生年金保険" }, missing: ["displayName"] },
      { employee: { displayName: "  ", applicableInsurance: "健康保険・厚生年金保険" }, missing: ["displayName"] },
      { employee: { displayName: "山田太郎" }, missing: ["applicableInsurance"] },
      { employee: { displayName: "山田太郎", applicableInsurance: "" }, missing: ["applicableInsurance"] },
      { employee: {}, missing: ["displayName", "applicableInsurance"] },
    ])("records a resignation and stores missing fields $missing in the draft validation", async ({ employee, missing }) => {
      const repository = fakeRepository();
      const result = await procedureCreateFromEmployeeEvent({ clientId: "client-1", kind: "leave", leaveDate: "2026-09-30", employee }, ports(repository));
      expect(result).toMatchObject({ outcome: "created", missingFields: missing });
      expect(repository.createProcedure).toHaveBeenCalledTimes(1);
      expect(repository.createDraft).toHaveBeenCalledTimes(1);
      expect(repository.createDeadline).toHaveBeenCalledTimes(1);
      const validation = JSON.parse(vi.mocked(repository.createDraft).mock.calls[0][0].validationJson);
      expect(validation.errors).toEqual(missing);
    });

    it("stores the resignation date as the left date of an employee registered by the resignation itself", async () => {
      const repository = fakeRepository();
      const result = await procedureCreateFromEmployeeEvent(
        { clientId: "client-1", kind: "leave", leaveDate: "2026-09-30", employee: { displayName: "山田太郎", applicableInsurance: "健康保険・厚生年金保険" } },
        ports(repository),
      );
      expect(result).toMatchObject({ outcome: "created" });
      expect(repository.createEmployee).toHaveBeenCalledWith(expect.objectContaining({ leftOn: "2026-09-30" }));
      expect(repository.markEmployeeLeft).not.toHaveBeenCalled();
    });

    it.each([
      { leaveDate: "2026-09-30", lossDate: "2026-10-01", deadlineOn: "2026-10-06" },
      { leaveDate: "2026-12-31", lossDate: "2027-01-01", deadlineOn: "2027-01-06" },
    ])("saves the loss draft and a deadline for resignation on $leaveDate", async ({ leaveDate, lossDate, deadlineOn }) => {
      const repository = fakeRepository();
      const result = await procedureCreateFromEmployeeEvent(
        {
          clientId: "client-1",
          kind: "leave",
          leaveDate,
          employee: { displayName: "山田太郎", applicableInsurance: "健康保険・厚生年金保険" },
        },
        ports(repository),
      );
      expect(result).toMatchObject({ outcome: "created", deadlineOn, missingFields: [] });
      expect(vi.mocked(repository.createDeadline)).toHaveBeenCalledWith({ id: "id", procedureCaseId: "id", dueOn: deadlineOn });
      expect(vi.mocked(repository.createDraft)).toHaveBeenCalledWith({
        id: "id",
        procedureCaseId: "id",
        payload: JSON.stringify({
          displayName: "山田太郎",
          applicableInsurance: "健康保険・厚生年金保険",
          leaveDate,
          lossDate,
        }),
        schemaVersion: "shaho-loss-v1",
        validationJson: JSON.stringify({ errors: [] }),
      });
      const validation = JSON.parse(vi.mocked(repository.createDraft).mock.calls[0][0].validationJson);
      expect(validation.errors).toEqual([]);
    });
  });

  describe("join with incomplete information", () => {
    const incompleteJoin = { displayName: "山田太郎", hiredOn: "2027-01-13" };

    it("saves the deadline five days after the hire date while information is still being collected", async () => {
      const repository = fakeRepository();
      const result = await procedureCreateFromEmployeeEvent({ clientId: "client-1", kind: "join", employee: incompleteJoin }, ports(repository));
      expect(result.outcome).toBe("collecting_info");
      expect(vi.mocked(repository.createDeadline)).toHaveBeenCalledTimes(1);
      expect(vi.mocked(repository.createDeadline)).toHaveBeenCalledWith({ id: "id", procedureCaseId: "id", dueOn: "2027-01-18" });
    });

    it("saves no deadline while the hire date is unknown", async () => {
      const repository = fakeRepository();
      const result = await procedureCreateFromEmployeeEvent({ clientId: "client-1", kind: "join", employee: { displayName: "山田太郎" } }, ports(repository));
      expect(result.outcome).toBe("collecting_info");
      expect(vi.mocked(repository.createDeadline)).not.toHaveBeenCalled();
    });

    it("does not add a second deadline when the case already has one", async () => {
      const repository = fakeRepository({
        find: vi.fn().mockResolvedValue({
          id: "procedure-1",
          clientId: "client-1",
          employeeId: "employee-1",
          kind: "social_insurance_acquisition",
          status: "collecting_info",
          eventDate: "2027-01-13",
          createdAt: "earlier",
        }),
        findDeadline: vi.fn().mockResolvedValue({ id: "deadline-1", procedureCaseId: "procedure-1", dueOn: "2027-01-18" }),
      });
      await procedureCreateFromEmployeeEvent(
        { clientId: "client-1", kind: "join", procedureCaseId: "procedure-1", employee: incompleteJoin },
        ports(repository),
      );
      expect(vi.mocked(repository.createDeadline)).not.toHaveBeenCalled();
    });

    it("does not record a question twice for a field the case already asks about", async () => {
      const existingCase = {
        id: "procedure-1",
        clientId: "client-1",
        employeeId: "employee-1",
        kind: "social_insurance_acquisition",
        status: "collecting_info",
        eventDate: "2027-01-13",
        createdAt: "earlier",
      };
      const repository = fakeRepository({
        find: vi.fn().mockResolvedValue(existingCase),
        findDeadline: vi.fn().mockResolvedValue({ id: "deadline-1", procedureCaseId: "procedure-1", dueOn: "2027-01-18" }),
        listQuestions: vi.fn().mockResolvedValue([
          {
            id: "question-1",
            procedureCaseId: "procedure-1",
            fieldKey: "applicableInsurance",
            question: "加入保険を入力してください。",
            answer: null,
            createdAt: "earlier",
          },
        ]),
      });
      const result = await procedureCreateFromEmployeeEvent(
        { clientId: "client-1", kind: "join", procedureCaseId: "procedure-1", employee: incompleteJoin },
        ports(repository),
      );
      expect(result.outcome).toBe("collecting_info");
      const askedFieldKeys = vi.mocked(repository.createQuestion).mock.calls.map(([record]) => (record as { fieldKey: string }).fieldKey);
      expect(askedFieldKeys).not.toContain("applicableInsurance");
      expect(new Set(askedFieldKeys).size).toBe(askedFieldKeys.length);
    });
  });
});
