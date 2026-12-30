export interface PasswordHasher {
  hash(password: string): Promise<string>;
  verify(password: string, encodedHash: string | null): Promise<boolean>;
}
