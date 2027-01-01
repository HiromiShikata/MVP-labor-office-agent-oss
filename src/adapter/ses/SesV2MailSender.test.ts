import { describe, expect, it, vi } from "vitest";
import { SesRequestFailedError, SesV2MailSender } from "./SesV2MailSender";

const sender = (fetchFunction: typeof fetch) =>
  new SesV2MailSender(
    {
      region: "us-east-1",
      accessKeyId: "AKIDEXAMPLE",
      secretAccessKey: "secret-value",
      fromAddress: "operator@example.com",
      now: () => new Date("2026-12-28T01:02:03.000Z"),
    },
    fetchFunction,
  );

describe("SesV2MailSender", () => {
  it("posts the plain-text SES v2 message to the regional endpoint", async () => {
    const requests: Request[] = [];
    const fetchFunction = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      requests.push(new Request(input, init));
      return new Response(null, { status: 200 });
    }) as typeof fetch;

    await sender(fetchFunction).send({ to: "recipient@example.com", subject: "Subject", textBody: "Body" });

    expect(fetchFunction).toHaveBeenCalledOnce();
    expect(requests[0].method).toBe("POST");
    expect(requests[0].url).toBe("https://email.us-east-1.amazonaws.com/v2/email/outbound-emails");
    await expect(requests[0].json()).resolves.toEqual({
      FromEmailAddress: "operator@example.com",
      Destination: { ToAddresses: ["recipient@example.com"] },
      Content: { Simple: { Subject: { Data: "Subject", Charset: "UTF-8" }, Body: { Text: { Data: "Body", Charset: "UTF-8" } } } },
    });
    expect(requests[0].headers.get("authorization")).toMatch(/^AWS4-HMAC-SHA256 /);
    expect(requests[0].headers.get("x-amz-date")).toBe("20261228T010203Z");
  });

  it.each([
    { status: 400, errorType: undefined, suffix: "" },
    { status: 500, errorType: "ThrottlingException:extra", suffix: " (ThrottlingException)" },
  ])("maps SES failure without disclosing message data", async ({ status, errorType, suffix }) => {
    const fetchFunction = vi.fn(
      async () => new Response("recipient@example.com Subject Body secret-value", { status, headers: errorType ? { "x-amzn-errortype": errorType } : {} }),
    ) as typeof fetch;

    await expect(sender(fetchFunction).send({ to: "recipient@example.com", subject: "Subject", textBody: "Body" })).rejects.toEqual(
      new SesRequestFailedError(`Amazon SES SendEmail failed with HTTP ${status}${suffix}`),
    );
  });
});
