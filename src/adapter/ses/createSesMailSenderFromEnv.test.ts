import { describe, expect, it } from "vitest";
import { MailConfigurationError } from "../../domain/mail/mail-sender";
import { createSesMailSenderFromEnv } from "./createSesMailSenderFromEnv";

describe("createSesMailSenderFromEnv", () => {
  it("creates a sender from complete environment values", () => {
    const sender = createSesMailSenderFromEnv({
      SES_REGION: "us-east-1",
      SES_ACCESS_KEY_ID: "id",
      SES_SECRET_ACCESS_KEY: "secret",
      MAIL_FROM_ADDRESS: "from@example.com",
    });
    expect(sender.constructor.name).toBe("SesV2MailSender");
  });

  it.each([
    ["SES_REGION", { SES_ACCESS_KEY_ID: "id", SES_SECRET_ACCESS_KEY: "secret", MAIL_FROM_ADDRESS: "from@example.com" }],
    ["SES_ACCESS_KEY_ID", { SES_REGION: "us-east-1", SES_SECRET_ACCESS_KEY: "secret", MAIL_FROM_ADDRESS: "from@example.com" }],
    ["SES_SECRET_ACCESS_KEY", { SES_REGION: "us-east-1", SES_ACCESS_KEY_ID: "id", MAIL_FROM_ADDRESS: "from@example.com" }],
    ["MAIL_FROM_ADDRESS", { SES_REGION: "us-east-1", SES_ACCESS_KEY_ID: "id", SES_SECRET_ACCESS_KEY: "secret" }],
  ])("reports only the missing variable name: %s", (missing, environment) => {
    expect(() => createSesMailSenderFromEnv(environment)).toThrow(new MailConfigurationError(`Missing mail configuration: ${missing}`));
  });

  it("reports empty values without exposing values", () => {
    expect(() =>
      createSesMailSenderFromEnv({ SES_REGION: "", SES_ACCESS_KEY_ID: "id", SES_SECRET_ACCESS_KEY: "secret", MAIL_FROM_ADDRESS: "from@example.com" }),
    ).toThrow(/SES_REGION/);
  });
});
