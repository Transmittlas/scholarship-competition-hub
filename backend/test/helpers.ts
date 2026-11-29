import type { FastifyInstance, InjectOptions } from "fastify";
import { buildApp } from "../src/app";
import { createDb } from "../src/db/db";
import type { Db } from "../src/db/db";
import { migrate } from "../src/db/migrate";
import { createMemoryMailer } from "../src/lib/mailer";
import { seedAdmin, seedDocumentTypes } from "../src/db/seed";
import type { Config } from "../src/config";

export const ORIGIN = "http://127.0.0.1:3000";
export const BASE_NOW = new Date("2026-12-01T03:00:00Z");   // 10:00 in Bandung
export const clock = { current: BASE_NOW };
export const config: Config = {
  port: 0, production: false, webOrigins: [ORIGIN], webBaseUrl: ORIGIN, databaseUrl: process.env.TEST_DATABASE_URL ?? "postgres://postgres@127.0.0.1:5433/match_test",
  cookieSecret: "test-cookie-secret-test-cookie-secret", cronSecret: "cron-secret", resendApiKey: null, mailFrom: "test@example.com", geminiApiKey: null, geminiModel: "gemini-test",
};

export type Harness = Awaited<ReturnType<typeof createHarness>>;

export async function createHarness(overrides: Partial<Config> = {}, fetchImpl?: typeof fetch) {
  const db: Db = createDb(config.databaseUrl, false);
  await db.query("drop schema public cascade; create schema public;");
  await migrate(db);
  await seedDocumentTypes(db);
  await seedAdmin(db, "admin@itb.ac.id", "correct-horse-battery");
  const mailer = createMemoryMailer();
  clock.current = BASE_NOW;
  const app: FastifyInstance = await buildApp({ config: { ...config, ...overrides }, db, mailer, fetchImpl, now: (): Date => clock.current });
  return { app, db, mailer, close: async (): Promise<void> => { await app.close(); await db.close(); } };
}

export class Client {
  cookies = new Map<string, string>();
  constructor(private readonly app: FastifyInstance, private readonly origin: string | null = ORIGIN) {}

  async call(method: InjectOptions["method"], url: string, payload?: unknown, headers: Record<string, string> = {}) {
    const cookie: string = [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
    const response = await this.app.inject({ method, url, payload: payload as InjectOptions["payload"], headers: { ...(cookie ? { cookie } : {}), ...(this.origin ? { origin: this.origin } : {}), ...headers } });
    for (const c of response.cookies) { if (c.value === "") this.cookies.delete(c.name); else this.cookies.set(c.name, c.value); }
    let body: any = null;
    try { body = response.body ? JSON.parse(response.body) : null; } catch { body = response.body; }
    return { status: response.statusCode, body, headers: response.headers, cookies: response.cookies };
  }
  get = (url: string) => this.call("GET", url);
  post = (url: string, payload?: unknown, headers?: Record<string, string>) => this.call("POST", url, payload ?? {}, headers);
  put = (url: string, payload: unknown) => this.call("PUT", url, payload);
  patch = (url: string, payload: unknown) => this.call("PATCH", url, payload);
  del = (url: string) => this.call("DELETE", url);
}

export const tokenFrom = (text: string): string => /#token=([\w-]+)/.exec(text)![1]!;
export const lastMail = (h: Harness, to: string) => h.mailer.outbox.filter((m) => m.to === to).at(-1)!;

export async function signInAs(h: Harness, email: string, password: string): Promise<Client> {
  const client = new Client(h.app);
  const res = await client.post("/auth/sign-in", { email, password });
  if (res.status !== 200) throw new Error(`sign-in failed for ${email}: ${res.status} ${JSON.stringify(res.body)}`);
  return client;
}

/** Registers + verifies + signs in a student. */
export async function newStudent(h: Harness, email: string, password = "student-password-1"): Promise<Client> {
  const anon = new Client(h.app);
  expectOk((await anon.post("/auth/sign-up", { email, password })).status, 201);
  await anon.post("/auth/verify-email", { token: tokenFrom(lastMail(h, email).text) });
  return signInAs(h, email, password);
}

function expectOk(actual: number, expected: number): void { if (actual !== expected) throw new Error(`expected ${expected}, got ${actual}`); }

export const deadlineIn = (days: number): string => {
  const d = new Date(BASE_NOW.getTime() + days * 86_400_000);
  return `${d.toISOString().slice(0, 10)}T16:59:00+07:00`;
};
