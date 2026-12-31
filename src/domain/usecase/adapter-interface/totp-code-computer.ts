export type TotpCodeComputer = (secret: Uint8Array, unixSeconds: number) => Promise<string>;
