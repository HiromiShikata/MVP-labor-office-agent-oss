export type MailMessage = { to: string; subject: string; textBody: string };

export interface MailSender {
  send(message: MailMessage): Promise<void>;
}

export class MailConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MailConfigurationError";
  }
}
