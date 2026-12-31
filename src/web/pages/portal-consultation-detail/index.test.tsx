import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UNWRITTEN_ANSWER_BODY } from "../../../domain/consultation/unwritten-answer-body";
import { PortalConsultationDetailPage } from ".";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const followUpConsultation = {
  id: "consultation-1",
  clientId: "client-1",
  subject: "有給休暇",
  question: "週3日勤務の有給休暇は何日ですか",
  status: "auto_answered",
  answer: { body: "5日です。", citations: [] },
};

function installFollowUpFetch(postResponse: () => Response) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input) === "/api/notice") return jsonResponse({ purpose: "利用目的の説明", retention: "保存期間の説明", noticeVersion: "v2" });
    if (init?.method === "POST") return postResponse();
    return jsonResponse({ consultation: followUpConsultation });
  });
  vi.stubGlobal("fetch", fetchMock);
  const assign = vi.fn();
  vi.stubGlobal("location", { pathname: "/portal/consultations/consultation-1", assign });
  return { fetchMock, assign };
}

async function submitFollowUp() {
  fireEvent.change(await screen.findByRole("textbox", { name: "追加の質問" }), { target: { value: "週4日の場合は何日ですか" } });
  fireEvent.click(screen.getByRole("button", { name: "送信" }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("PortalConsultationDetailPage", () => {
  it("does not expose the unwritten office stub as a client answer", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({
          consultation: {
            id: "consultation-1",
            subject: "有給休暇",
            question: "週3日勤務の有給休暇は何日ですか",
            status: "needs_review",
            answer: { body: UNWRITTEN_ANSWER_BODY, citations: [] },
          },
        }),
      ),
    );
    window.history.pushState({}, "", "/portal/consultations/consultation-1");
    render(<PortalConsultationDetailPage />);
    expect(await screen.findByText("週3日勤務の有給休暇は何日ですか")).toBeTruthy();
    expect(screen.queryByText("確認が必要です。")).toBeNull();
    expect(screen.queryByRole("heading", { level: 2, name: "回答" })).toBeNull();
  });

  it("posts the additional question as a new consultation and navigates to it", async () => {
    const { fetchMock, assign } = installFollowUpFetch(() => jsonResponse({ consultationId: "consultation-2", status: "needs_review" }));
    render(<PortalConsultationDetailPage />);
    await submitFollowUp();
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/portal/consultations/consultation-2"));
    const post = fetchMock.mock.calls.find(([input, init]) => String(input) === "/api/consultations" && init?.method === "POST");
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({ clientId: "client-1", subject: "有給休暇（追加の質問）", body: "週4日の場合は何日ですか" });
  });

  it("shows the consent checkbox when the server answers 403", async () => {
    const { assign } = installFollowUpFetch(() => jsonResponse({ error: "consent_required" }, 403));
    render(<PortalConsultationDetailPage />);
    await screen.findByRole("textbox", { name: "追加の質問" });
    expect(screen.queryByRole("checkbox", { name: "利用目的への同意" })).toBeNull();
    await submitFollowUp();
    expect(await screen.findByRole("checkbox", { name: "利用目的への同意" })).toBeTruthy();
    expect(assign).not.toHaveBeenCalled();
  });

  it("renders the approved portal question, answer lines, evidence links, and additional question form", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({
          consultation: {
            id: "consultation-1",
            clientName: "架空商事株式会社",
            topic: "休暇",
            confidence: 0.78,
            subject: "有給休暇",
            question: "週3日勤務の有給休暇は何日ですか",
            status: "auto_answered",
            label: "AI が自動回答済み",
            answer: {
              body: "5日です。\n勤務日数に応じます。",
              citations: [{ title: "労働基準法", locator: "第39条", sourceUrl: "https://laws.e-gov.go.jp/", excerpt: "使用者は休暇を与えなければならない。…" }],
            },
          },
        }),
      ),
    );
    window.history.pushState({}, "", "/portal/consultations/consultation-1");
    render(<PortalConsultationDetailPage />);
    expect(await screen.findByRole("heading", { level: 1, name: "有給休暇" })).toBeTruthy();
    expect(screen.queryByText(/架空商事株式会社|確信度/)).toBeNull();
    expect(screen.getByRole("link", { name: "相談" }).getAttribute("href")).toBe("/portal/consultations");
    expect(screen.getByText("AI が自動回答済み")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "質問" })).toBeTruthy();
    expect(screen.getByText("週3日勤務の有給休暇は何日ですか")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "回答" })).toBeTruthy();
    expect(screen.getByText("5日です。")).toBeTruthy();
    expect(screen.getByText("勤務日数に応じます。")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "根拠" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "[1] 労働基準法 第39条" })).toBeTruthy();
    expect(screen.getByText("使用者は休暇を与えなければならない。…")).toBeTruthy();
    expect(screen.getByRole("link", { name: "https://laws.e-gov.go.jp/" }).getAttribute("href")).toBe("https://laws.e-gov.go.jp/");
    expect(screen.getByRole("textbox", { name: "追加の質問" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "送信" })).toBeTruthy();
  });

  it("shows the review next step for pending detail and not for replied detail", async () => {
    let status = "needs_review";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({
          consultation: {
            id: "consultation-1",
            clientId: "client-1",
            subject: "相談",
            question: "質問",
            status,
            reasons: ["insufficient_evidence"],
          },
        }),
      ),
    );
    window.history.pushState({}, "", "/portal/consultations/consultation-1");
    const { unmount } = render(<PortalConsultationDetailPage />);
    expect(await screen.findByText("関連する条文が見つからなかったため、社労士が確認して返信します。")).toBeTruthy();
    unmount();
    status = "replied";
    render(<PortalConsultationDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "相談" });
    expect(screen.queryByText("関連する条文が見つからなかったため、社労士が確認して返信します。")).toBeNull();
  });

  it.each([{ reasons: [] }, { reasons: undefined }])("shows no stop notice for a pending detail whose reasons are $reasons", async ({ reasons }) => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({
          consultation: { id: "consultation-1", clientId: "client-1", subject: "相談", question: "質問", status: "needs_review", reasons },
        }),
      ),
    );
    window.history.pushState({}, "", "/portal/consultations/consultation-1");
    render(<PortalConsultationDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "相談" });
    expect(screen.queryByText("社労士が内容を確認して返信します。")).toBeNull();
  });

  it("shows an error state when the portal detail load fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ error: "unavailable" }, 503)),
    );
    window.history.pushState({}, "", "/portal/consultations/missing");
    render(<PortalConsultationDetailPage />);
    await waitFor(() => expect(screen.getByTestId("error-state")).toBeTruthy());
  });
});
