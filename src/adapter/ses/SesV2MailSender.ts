import type { MailMessage, MailSender } from "../../domain/mail/mail-sender";
import { createAwsSigV4Headers } from "../crypto/WebCryptoAwsSigV4";

export class SesRequestFailedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SesRequestFailedError";
  }
}

export class SesV2MailSender implements MailSender {
  constructor(
    private readonly config: { region: string; accessKeyId: string; secretAccessKey: string; fromAddress: string; now: () => Date },
    private readonly fetchFunction: typeof fetch = fetch,
  ) {}

  async send(message: MailMessage): Promise<void> {
    const url = new URL(`https://email.${this.config.region}.amazonaws.com/v2/email/outbound-emails`);
    const body = JSON.stringify({
      FromEmailAddress: this.config.fromAddress,
      Destination: { ToAddresses: [message.to] },
      Content: { Simple: { Subject: { Data: message.subject, Charset: "UTF-8" }, Body: { Text: { Data: message.textBody, Charset: "UTF-8" } } } },
    });
    const signedHeaders = await createAwsSigV4Headers({
      method: "POST",
      url,
      region: this.config.region,
      service: "ses",
      accessKeyId: this.config.accessKeyId,
      secretAccessKey: this.config.secretAccessKey,
      headers: { "content-type": "application/json" },
      body,
      amzDate: this.config
        .now()
        .toISOString()
        .replace(/[-:]|\.\d{3}/g, ""),
    });
    const response = await this.fetchFunction(url, { method: "POST", headers: { "content-type": "application/json", ...signedHeaders }, body });
    if (response.ok) return;
    const errorType = response.headers.get("x-amzn-errortype");
    const suffix = errorType ? ` (${errorType.split(":", 1)[0]})` : "";
    throw new SesRequestFailedError(`Amazon SES SendEmail failed with HTTP ${response.status}${suffix}`);
  }
}
