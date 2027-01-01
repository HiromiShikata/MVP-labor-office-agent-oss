import type { MailSender } from "../mail/mail-sender";
import type { OperatorErrorEventRepository } from "./operator-error-event-repository";

export type OperatorErrorNotificationDeps = {
  enabled: boolean;
  eventRepository: OperatorErrorEventRepository;
  loadMailConfig: () => { sender: MailSender; operatorAddress: string };
  now: () => Date;
  newId: () => string;
};
