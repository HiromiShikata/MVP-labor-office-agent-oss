import { MailConfigurationError, type MailSender } from "../../domain/mail/mail-sender";
import { SesV2MailSender } from "./SesV2MailSender";

export const createSesMailSenderFromEnv = (
  env: { SES_REGION?: string; SES_ACCESS_KEY_ID?: string; SES_SECRET_ACCESS_KEY?: string; MAIL_FROM_ADDRESS?: string },
  now: () => Date = () => new Date(),
): MailSender => {
  const names = ["SES_REGION", "SES_ACCESS_KEY_ID", "SES_SECRET_ACCESS_KEY", "MAIL_FROM_ADDRESS"] as const;
  const missing = names.filter((name) => !env[name]);
  if (missing.length > 0) throw new MailConfigurationError(`Missing mail configuration: ${missing.join(", ")}`);
  return new SesV2MailSender({
    region: env.SES_REGION as string,
    accessKeyId: env.SES_ACCESS_KEY_ID as string,
    secretAccessKey: env.SES_SECRET_ACCESS_KEY as string,
    fromAddress: env.MAIL_FROM_ADDRESS as string,
    now,
  });
};
