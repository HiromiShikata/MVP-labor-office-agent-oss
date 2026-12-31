import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PortalProcedureDetailPage } from ".";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const item = (fieldKey: string, label: string, format: string, value: string | null, options: string[] = []) => ({
  fieldKey,
  label,
  format,
  value,
  options,
});

const detail = (address: string | null, gender: string | null) => ({
  procedureCase: {
    id: "procedure-1",
    clientId: "client-1",
    clientName: "架空商事株式会社",
    employeeName: "架空花子",
    kind: "social_insurance_acquisition",
    status: "collecting_info",
    eventDate: "2027-01-13",
  },
  deadline: null,
  draft: null,
  deadlineRule: "事実発生日から 5 日以内",
  information: [
    item("hiredOn", "資格取得年月日", "date", "2027-01-13"),
    item("monthlyPayYen", "報酬月額", "yen", "320000"),
    item("gender", "性別", "text", gender, ["女性", "男性"]),
    item("address", "住所", "text", address),
    item("birthDate", "生年月日", "date", null),
  ],
});

function installFetch() {
  let answered = false;
  const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method === "POST") {
      answered = true;
      return jsonResponse({ procedure: { id: "procedure-1", status: "collecting_info" } });
    }
    return jsonResponse(answered ? detail("東京都港区架空町1-2-3", "女性") : detail(null, null));
  });
  vi.stubGlobal("fetch", fetchMock);
  window.history.pushState({}, "", "/portal/procedures/procedure-1");
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("PortalProcedureDetailPage", () => {
  it("shows progress, people, dates, the deadline, filled items and missing inputs", async () => {
    installFetch();
    render(<PortalProcedureDetailPage />);
    expect(await screen.findByRole("heading", { name: "進み具合" })).toBeTruthy();
    expect(screen.getByText("架空商事株式会社　・　架空花子", { normalizer: (text) => text })).toBeTruthy();
    expect(screen.getByText(/入社日.*2027年1月13日/)).toBeTruthy();
    expect(screen.getByText(/期限.*事実発生日から 5 日以内/)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "入力済み" })).toBeTruthy();
    expect(screen.getByText("2027年1月13日")).toBeTruthy();
    expect(screen.getByText("320,000円")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "不足" })).toBeTruthy();
    expect(screen.getByLabelText("性別")).toBeTruthy();
    expect(screen.getByLabelText("住所")).toBeTruthy();
    expect(screen.getByLabelText("生年月日")).toBeTruthy();
    expect(screen.queryByLabelText("報酬月額")).toBeNull();
  });

  it("posts only the filled inputs and reloads", async () => {
    const fetchMock = installFetch();
    render(<PortalProcedureDetailPage />);
    fireEvent.change(await screen.findByLabelText("住所"), { target: { value: "東京都港区架空町1-2-3" } });
    fireEvent.change(screen.getByLabelText("性別"), { target: { value: "女性" } });
    fireEvent.click(screen.getByRole("button", { name: "回答する" }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/procedures/procedure-1/answer",
        expect.objectContaining({ method: "POST", body: JSON.stringify({ answers: { gender: "女性", address: "東京都港区架空町1-2-3" } }) }),
      ),
    );
    expect(await screen.findByText("東京都港区架空町1-2-3")).toBeTruthy();
    expect(screen.queryByLabelText("住所")).toBeNull();
  });
});
