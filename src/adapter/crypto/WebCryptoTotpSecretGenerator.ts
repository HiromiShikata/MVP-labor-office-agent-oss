import { TOTP_SECRET_BYTES } from "../../domain/two-factor/two-factor";
import type { TotpSecretGenerator } from "../../domain/usecase/adapter-interface/totp-secret-generator";

export class WebCryptoTotpSecretGenerator implements TotpSecretGenerator {
  generate() {
    const bytes = new Uint8Array(TOTP_SECRET_BYTES);
    crypto.getRandomValues(bytes);
    return bytes;
  }
}
