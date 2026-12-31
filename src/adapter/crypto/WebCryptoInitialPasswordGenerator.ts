import type { InitialPasswordGenerator } from "../../domain/usecase/adapter-interface/initial-password-generator";
import { PASSWORD_MIN_LENGTH } from "../../domain/user/password-policy";

const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789-_";
export class WebCryptoInitialPasswordGenerator implements InitialPasswordGenerator {
  generate() {
    const bytes = new Uint8Array(PASSWORD_MIN_LENGTH);
    crypto.getRandomValues(bytes);
    return [...bytes].map((byte) => alphabet[byte % alphabet.length]).join("");
  }
}
