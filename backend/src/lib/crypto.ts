import { createHash, createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";

const SCRYPT = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 } as const;
const KEY_LENGTH = 64;

function scrypt(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject): void => {
    scryptCallback(password.normalize("NFKC"), salt, KEY_LENGTH, SCRYPT, (error: Error | null, key: Buffer): void => { error ? reject(error) : resolve(key); });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt: Buffer = randomBytes(16);
  const key: Buffer = await scrypt(password, salt);
  return `scrypt$${SCRYPT.N}$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, n, salt, hash] = stored.split("$");
  if (scheme !== "scrypt" || Number(n) !== SCRYPT.N || !salt || !hash) return false;
  const expected: Buffer = Buffer.from(hash, "base64url");
  const actual: Buffer = await scrypt(password, Buffer.from(salt, "base64url"));
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/** Used when the e-mail is unknown so that response time does not reveal whether an account exists. */
export const dummyHashPromise: Promise<string> = hashPassword("match-dummy-password");

export function newToken(): string {
  return randomBytes(32).toString("base64url");
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function sign(secret: string, value: string): string {
  return createHmac("sha256", secret).update(value).digest("base64url");
}

export function safeEqual(a: string, b: string): boolean {
  const left: Buffer = Buffer.from(a);
  const right: Buffer = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
