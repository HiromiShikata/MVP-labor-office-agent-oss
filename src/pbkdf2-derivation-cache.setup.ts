type SubtleWithDerivation = {
  importKey(format: string, keyData: BufferSource, algorithm: unknown, extractable: boolean, keyUsages: KeyUsage[]): Promise<CryptoKey>;
  deriveBits(algorithm: unknown, baseKey: CryptoKey, length: number | null): Promise<ArrayBuffer>;
};

const subtleTarget = globalThis.crypto.subtle;
const subtle = subtleTarget as unknown as SubtleWithDerivation;
const originalImportKey = subtle.importKey.bind(subtleTarget);
const originalDeriveBits = subtle.deriveBits.bind(subtleTarget);

const passwordByKey = new WeakMap<CryptoKey, Uint8Array>();
const derivations = new Map<string, Promise<ArrayBuffer>>();
let computedDerivations = 0;

const bytesOf = (data: BufferSource): Uint8Array =>
  ArrayBuffer.isView(data) ? new Uint8Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)) : new Uint8Array(data.slice(0));
const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString("hex");
const algorithmName = (algorithm: unknown) => (typeof algorithm === "string" ? algorithm : (algorithm as { name?: unknown }).name);

subtle.importKey = async (format, keyData, algorithm, extractable, keyUsages) => {
  const key = await originalImportKey(format, keyData, algorithm, extractable, keyUsages);
  if (format === "raw" && algorithmName(algorithm) === "PBKDF2") passwordByKey.set(key, bytesOf(keyData));
  return key;
};

subtle.deriveBits = async (algorithm, baseKey, length) => {
  const password = passwordByKey.get(baseKey);
  const parameters = algorithm as { name?: unknown; salt?: BufferSource; iterations?: number; hash?: unknown };
  if (password === undefined || parameters.name !== "PBKDF2" || typeof parameters.hash !== "string" || parameters.salt === undefined) {
    computedDerivations += 1;
    return originalDeriveBits(algorithm, baseKey, length);
  }
  const cacheKey = [hex(password), hex(bytesOf(parameters.salt)), String(parameters.iterations), parameters.hash, String(length)].join("|");
  let pending = derivations.get(cacheKey);
  if (pending === undefined) {
    computedDerivations += 1;
    pending = originalDeriveBits(algorithm, baseKey, length);
    derivations.set(cacheKey, pending);
    pending.catch(() => derivations.delete(cacheKey));
  }
  return (await pending).slice(0);
};

export const pbkdf2DerivationsComputed = () => computedDerivations;
