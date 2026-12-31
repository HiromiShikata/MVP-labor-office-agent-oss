import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UNWRITTEN_ANSWER_BODY } from "../../../domain/consultation/unwritten-answer-body";
import { ConsultationDetailPage } from ".";

function renderDetail(answerBody: string, status = "needs_review", confidence = 0, answerHumanWritten = false) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input) === "/api/me") return new Response(JSON.stringify({ role: "Owner" }), { status: 200 });
      if (String(input) === "/api/consultations/consultation-1/answer" && init?.method === "PUT") {
        const { body } = JSON.parse(String(init.body)) as { body: string };
        return new Response(JSON.stringify({ answer: { body } }), { status: 200, headers: { "content-type": "application/json" } });
      }
      return new Response(
        JSON.stringify({
          consultation: {
            id: "consultation-1",
            clientId: "client-1",
            subject: "相談",
            question: "質問",
            status,
            answerHumanWritten,
            answer: { body: answerBody, confidence, citations: [] },
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }),
  );
  window.history.pushState({}, "", "/admin/consultations/consultation-1?clientId=client-1");
  render(<ConsultationDetailPage />);
}

afterEach(() => vi.unstubAllGlobals());

describe("ConsultationDetailPage approval controls", () => {
  it("shows the empty-answer writing prompt for the unwritten stub", async () => {
    renderDetail(UNWRITTEN_ANSWER_BODY);
    expect(await screen.findByRole("heading", { level: 2, name: "回答" })).toBeTruthy();
    expect(screen.queryByRole("heading", { level: 2, name: "AI の回答案" })).toBeNull();
    expect(screen.getByText("AI の回答案はありません。回答を書いて保存してください。")).toBeTruthy();
    expect(screen.queryByText(/確信度/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "回答を書く" }));
    const textbox = await screen.findByRole("textbox", { name: "回答" });
    expect((textbox as HTMLTextAreaElement).value).toBe("");
    expect(((await screen.findByRole("button", { name: "承認して返信" })) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText("回答を書いて保存するまで承認できません。")).toBeTruthy();
  });

  it("keeps the AI draft heading and confidence for a written AI draft", async () => {
    renderDetail("AI が作成した回答案です。", "needs_review", 0.9);
    expect(await screen.findByRole("heading", { level: 2, name: "AI の回答案" })).toBeTruthy();
    expect(screen.getByText("確信度 90%")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "回答を書く" })).toBeNull();
  });

  it("shows an office-written answer without AI confidence", async () => {
    renderDetail("社労士が書いた回答です。", "needs_review", 0, true);
    expect(await screen.findByRole("heading", { level: 2, name: "回答" })).toBeTruthy();
    expect(screen.queryByRole("heading", { level: 2, name: "AI の回答案" })).toBeNull();
    expect(screen.queryByText(/確信度/)).toBeNull();
    expect(screen.getByText("社労士が書いた回答です。")).toBeTruthy();
  });

  it("saves an office answer in place of the unwritten stub", async () => {
    renderDetail(UNWRITTEN_ANSWER_BODY);
    fireEvent.click(await screen.findByRole("button", { name: "回答を書く" }));
    fireEvent.change(await screen.findByRole("textbox", { name: "回答" }), { target: { value: "社労士が書いた回答です。" } });
    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    expect(await screen.findByRole("heading", { level: 2, name: "回答" })).toBeTruthy();
    expect(await screen.findByText("社労士が書いた回答です。")).toBeTruthy();
    expect(screen.queryByText(/確信度/)).toBeNull();
    expect(await screen.findByRole("button", { name: "編集" })).toBeTruthy();
  });

  it("changes an edited AI draft to an office-written answer", async () => {
    renderDetail("AI が作成した回答案です。", "needs_review", 0.9);
    fireEvent.click(await screen.findByRole("button", { name: "編集" }));
    fireEvent.change(await screen.findByRole("textbox", { name: "AI の回答案" }), { target: { value: "社労士が書いた回答です。" } });
    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    expect(await screen.findByRole("heading", { level: 2, name: "回答" })).toBeTruthy();
    expect(screen.queryByText(/確信度/)).toBeNull();
  });

  it("disables approval for the unwritten answer and explains why", async () => {
    renderDetail(UNWRITTEN_ANSWER_BODY);
    const approve = (await screen.findByRole("button", { name: "承認して返信" })) as HTMLButtonElement;
    expect(approve.disabled).toBe(true);
    expect(screen.getByText("回答を書いて保存するまで承認できません。")).toBeTruthy();
  });

  it("keeps approval enabled for a written AI draft", async () => {
    renderDetail("AI が作成した回答案です。");
    expect(((await screen.findByRole("button", { name: "承認して返信" })) as HTMLButtonElement).disabled).toBe(false);
  });

  it("disables approval while editing until the office saves or cancels", async () => {
    renderDetail("AI が作成した回答案です。");
    fireEvent.click(await screen.findByRole("button", { name: "編集" }));
    expect(((await screen.findByRole("button", { name: "承認して返信" })) as HTMLButtonElement).disabled).toBe(true);
  });
});
