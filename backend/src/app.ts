import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import Fastify from "fastify";
import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { ZodError } from "zod";
import type { Config } from "./config";
import type { Db } from "./db/db";
import { HttpError, forbidden } from "./lib/errors";
import type { Mailer } from "./lib/mailer";
import { sha256 } from "./lib/crypto";
import { registerAuthRoutes } from "./modules/auth";
import { registerChecklistRoutes } from "./modules/checklist";
import { registerContributorRoutes } from "./modules/contributor";
import { registerOpportunityRoutes } from "./modules/opportunities";
import { registerProfileRoutes } from "./modules/profile";
import { registerReminderRoutes } from "./modules/reminders";
import { registerSavedRoutes } from "./modules/saved";
import { registerAdminRoutes } from "./modules/admin";

export type AppDeps = Readonly<{ config: Config; db: Db; mailer: Mailer; fetchImpl?: typeof fetch; now?: () => Date }>;
export type Ctx = Readonly<{ config: Config; db: Db; mailer: Mailer; fetchImpl: typeof fetch; now: () => Date }>;

const unsafeMethods: ReadonlySet<string> = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export async function buildApp(deps: AppDeps): Promise<FastifyInstance> {
  const ctx: Ctx = { config: deps.config, db: deps.db, mailer: deps.mailer, fetchImpl: deps.fetchImpl ?? fetch, now: deps.now ?? ((): Date => new Date()) };
  const app: FastifyInstance = Fastify({ logger: deps.config.production ? { level: "info", redact: ["req.headers.cookie", "req.headers.authorization"] } : false, bodyLimit: 256 * 1024, trustProxy: true });

  await app.register(cookie);
  await app.register(cors, { origin: [...deps.config.webOrigins], credentials: true, methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"], allowedHeaders: ["Content-Type", "Idempotency-Key", "Accept"], maxAge: 600 });

  // CSRF defence: cookies are SameSite=None in production (API and web live on different origins), so every state-changing
  // request must come from a trusted browser origin. Requests without Origin (curl, cron) carry no browser cookies of value.
  app.addHook("onRequest", async (request: FastifyRequest): Promise<void> => {
    if (!unsafeMethods.has(request.method)) return;
    const origin: string | undefined = request.headers.origin;
    if (origin !== undefined && !deps.config.webOrigins.includes(origin)) throw forbidden("Origin not allowed.");
  });

  registerIdempotency(app, ctx);

  app.setErrorHandler((error: FastifyError | Error, request: FastifyRequest, reply: FastifyReply): void => {
    if (error instanceof HttpError) { void reply.status(error.status).send({ error: { code: error.code, message: error.message, details: error.details } }); return; }
    if (error instanceof ZodError) { void reply.status(400).send({ error: { code: "validation_failed", message: "The request is invalid.", details: error.issues.map((i) => ({ path: i.path.join("."), message: i.message })) } }); return; }
    const status: number = "statusCode" in error && typeof error.statusCode === "number" ? error.statusCode : 500;
    if (status >= 500) request.log.error({ err: error }, "Unhandled error"); else if (!deps.config.production) console.warn(error.message);
    void reply.status(status).send({ error: { code: status >= 500 ? "internal_error" : "bad_request", message: status >= 500 ? "Something went wrong on our side." : error.message } });
  });
  app.setNotFoundHandler((_request: FastifyRequest, reply: FastifyReply): void => { void reply.status(404).send({ error: { code: "not_found", message: "Not found." } }); });

  app.get("/health", async (): Promise<{ status: string }> => { await ctx.db.query("select 1"); return { status: "ok" }; });

  registerAuthRoutes(app, ctx);
  registerProfileRoutes(app, ctx);
  registerOpportunityRoutes(app, ctx);
  registerSavedRoutes(app, ctx);
  registerChecklistRoutes(app, ctx);
  registerReminderRoutes(app, ctx);
  registerContributorRoutes(app, ctx);
  registerAdminRoutes(app, ctx);
  return app;
}

/**
 * The frontend sends `Idempotency-Key` on every POST and retries on network errors and 5xx.
 * A retried request with the same key (and same body) replays the stored 2xx response instead of running again.
 * Sign-in is excluded because its response carries a Set-Cookie that cannot be replayed.
 */
function registerIdempotency(app: FastifyInstance, ctx: Ctx): void {
  const skip: ReadonlySet<string> = new Set(["/auth/sign-in", "/internal/jobs/daily-reminders"]);
  app.addHook("preHandler", async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const key: string | undefined = typeof request.headers["idempotency-key"] === "string" ? request.headers["idempotency-key"] : undefined;
    if (request.method !== "POST" || key === undefined || skip.has(request.url.split("?")[0] ?? "")) return;
    if (key.length > 100) return;
    const scope: string = request.cookies["match_session"] ? sha256(request.cookies["match_session"]).slice(0, 32) : "anon";
    const hash: string = sha256(`${request.url}\n${JSON.stringify(request.body ?? null)}`);
    const found = await ctx.db.query<{ request_hash: string; status_code: number; response_body: unknown }>("select request_hash, status_code, response_body from idempotency_keys where scope = $1 and key = $2", [scope, key]);
    const row = found.rows[0];
    if (row === undefined) return;
    if (row.request_hash !== hash) { await reply.status(422).send({ error: { code: "idempotency_key_reused", message: "This Idempotency-Key was already used with a different request." } }); return; }
    reply.header("Idempotent-Replay", "true");
    await (row.status_code === 204 ? reply.status(204).send() : reply.status(row.status_code).send(row.response_body));
  });
  app.addHook("onSend", async (request: FastifyRequest, reply: FastifyReply, payload: unknown): Promise<unknown> => {
    const key: string | undefined = typeof request.headers["idempotency-key"] === "string" ? request.headers["idempotency-key"] : undefined;
    if (request.method !== "POST" || key === undefined || key.length > 100 || skip.has(request.url.split("?")[0] ?? "") || reply.statusCode < 200 || reply.statusCode >= 300 || reply.getHeader("Idempotent-Replay")) return payload;
    const scope: string = request.cookies["match_session"] ? sha256(request.cookies["match_session"]).slice(0, 32) : "anon";
    const hash: string = sha256(`${request.url}\n${JSON.stringify(request.body ?? null)}`);
    let body: unknown = null;
    if (typeof payload === "string" && payload.length > 0) { try { body = JSON.parse(payload); } catch { body = null; } }
    await ctx.db.query("insert into idempotency_keys (key, scope, request_hash, status_code, response_body) values ($1, $2, $3, $4, $5) on conflict do nothing", [key, scope, hash, reply.statusCode, body === null ? null : JSON.stringify(body)]);
    return payload;
  });
}
