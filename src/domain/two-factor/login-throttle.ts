export type LoginThrottlePolicy = {
  accountMaxFailures: number;
  ipMaxFailures: number;
  windowSeconds: number;
  lockSeconds: number;
};

export function accountThrottleKey(email: string): string {
  return `account:${email.trim().toLowerCase()}`;
}

export function ipThrottleKey(clientIp: string): string {
  return `ip:${clientIp}`;
}
