import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import type { Ctx } from "../app";
import type { Queryable } from "../db/db";
import { dummyHashPromise, hashPassword, newToken, safeEqual, sha256, sign, verifyPassword } from "../lib/crypto";
import { conflict, forbidden, gone, notFound, tooMany, unauthorized } from "../lib/errors";
import { RateLimiter } from "../lib/ratelimit";
import { endSession, requireSession, sessionCookieOptions, startSession } from "../lib/session";
import type { Role } from "../lib/session";

// M1 — authentication. Endpoint shapes follow src/features/auth/auth.service.ts of the frontend exactly.

const emailSchema = z.string().trim().max(254).toLowerCase().pipe(z.email());
const passwordSchema = z.string().min(8, "Use at least 8 characters for your password.").max(200);
const tokenSchema = z.string().min(20).max(200);
export const itbEmail = /^[^\s@]+@(?:[a-z0-9-]+\.)*itb\.ac\.id$/;

const ACCESS_COOKIE = "match_access_request";
const TOKEN_TTL_MS = { verify_email: 24 * 3_600_000, reset_password: 3_600_000, activate_contributor: 7 * 86_400_000 } as const;
export type TokenPurpose = keyof typeof TOKEN_TTL_MS;

export async function issueToken(db: Queryable, userId: string, purpose: TokenPurpose, now: Date): Promise<string> {
  const token: string = newToken();
  await db.query("delete from auth_tokens where user_id = $1 and purpose = $2 and used_at is null", [userId, purpose]);
  await db.query("insert into auth_tokens (token_hash, user_id, purpose, expires_at) values ($1, $2, $3, $4)", [sha256(token), userId, purpose, new Date(now.getTime() + TOKEN_TTL_MS[purpose])]);
  return token;
}

/** Single-use: the UPDATE only matches an unused, unexpired token, so two concurrent requests cannot both consume it. */
async function consumeToken(db: Queryable, token: string, purpose: TokenPurpose, now: Date): Promise<string> {
  const used = await db.query<{ user_id: string }>("update auth_tokens set used_at = $3 where token_hash = $1 and purpose = $2 and used_at is null and expires_at > $3 returning user_id", [sha256(token), purpose, now]);
  const row = used.rows[0];
  if (row === undefined) throw gone();
  return row.user_id;
}

export function approvalLink(ctx: Ctx, token: string): string { return `${ctx.config.webBaseUrl}/create-password#token=${token}`; }

export function registerAuthRoutes(app: FastifyInstance, ctx: Ctx): void {
  const signInLimiter = new RateLimiter(10, 15 * 60_000);
  const mailLimiter = new RateLimiter(5, 15 * 60_000);
  const signUpLimiter = new RateLimiter(10, 60 * 60_000);
  const clientKey = (request: FastifyRequest, extra = ""): string => `${request.ip}|${extra}`;

  async function sendVerification(userId: string, email: string): Promise<void> {
    const token: string = await issueToken(ctx.db, userId, "verify_email", ctx.now());
    await ctx.mailer.send({ to: email, subject: "Verify your MATCH account", text: `Welcome to MATCH!\n\nVerify your ITB email address to finish creating your account:\n${ctx.config.webBaseUrl}/verify-email#token=${token}\n\nThis link expires in 24 hours. If you did not create an account, ignore this message.` });
  }

  app.post("/auth/sign-up", async (request, reply) => {
    if (!signUpLimiter.allow(clientKey(request))) throw tooMany();
    const body = z.object({ email: emailSchema, password: passwordSchema }).parse(request.body);
    if (!itbEmail.test(body.email)) throw forbidden("Please use your ITB email address (ending in @itb.ac.id or an ITB subdomain).");
    const hash: string = await hashPassword(body.password);
    const userId: string = await ctx.db.tx(async (db): Promise<string> => {
      const taken = await db.query("select 1 from users where email = $1", [body.email]);
      if (taken.rowCount) throw conflict("An account already exists for this email.");
      const created = await db.query<{ id: string }>("insert into users (email, password_hash, role) values ($1, $2, 'student') returning id", [body.email, hash]);
      const id: string = created.rows[0]!.id;
      await db.query("insert into profiles (user_id) values ($1)", [id]);
      return id;
    }).catch((error: unknown) => { if ((error as { code?: string }).code === "23505") throw conflict("An account already exists for this email."); throw error; });
    try { await sendVerification(userId, body.email); } catch (error: unknown) { request.log.error({ err: error }, "Could not send verification e-mail"); }
    return reply.status(201).send({ status: "verification_required" });
  });

  app.post("/auth/verify-email", async (request) => {
    const { token } = z.object({ token: tokenSchema }).parse(request.body);
    const userId: string = await consumeToken(ctx.db, token, "verify_email", ctx.now());
    await ctx.db.query("update users set email_verified_at = coalesce(email_verified_at, $2) where id = $1", [userId, ctx.now()]);
    return { status: "verified" };
  });

  app.post("/auth/resend-verification", async (request) => {
    const { email } = z.object({ email: emailSchema }).parse(request.body);
    if (!mailLimiter.allow(clientKey(request, email))) throw tooMany();
    const found = await ctx.db.query<{ id: string }>("select id from users where email = $1 and email_verified_at is null and password_hash is not null", [email]);
    const user = found.rows[0];
    if (user !== undefined) { try { await sendVerification(user.id, email); } catch (error: unknown) { request.log.error({ err: error }, "Could not send verification e-mail"); } }
    return { status: "accepted" };   // identical answer whether or not the account exists
  });

  app.post("/auth/sign-in", async (request, reply) => {
    const body = z.object({ email: emailSchema, password: z.string().min(1).max(200) }).parse(request.body);
    const limiterKey: string = clientKey(request, body.email);
    if (!signInLimiter.allow(limiterKey)) throw tooMany();
    const found = await ctx.db.query<{ id: string; password_hash: string | null; role: Role; email_verified_at: Date | null }>("select id, password_hash, role, email_verified_at from users where email = $1", [body.email]);
    const user = found.rows[0];
    const passwordOk: boolean = await verifyPassword(body.password, user?.password_hash ?? await dummyHashPromise);
    if (user === undefined || user.password_hash === null || !passwordOk) throw unauthorized("Incorrect email or password.");
    if (user.email_verified_at === null) throw forbidden("Verify your email address before signing in.");
    signInLimiter.reset(limiterKey);
    await startSession(ctx, reply, user.id);
    // The frontend type only knows "student" | "contributor"; admins are contributors with extra rights (see GET /auth/session for the exact role).
    return { status: "authenticated", role: user.role === "student" ? "student" : "contributor" };
  });

  app.post("/auth/sign-out", async (request, reply) => { await endSession(ctx, request, reply); return reply.status(204).send(); });

  /** Contract #2 — getSession(). */
  app.get("/auth/session", async (request) => {
    const session = await requireSession(ctx, request);
    return { userId: session.userId, role: session.role };
  });

  app.post("/auth/forgot-password", async (request) => {
    const { email } = z.object({ email: emailSchema }).parse(request.body);
    if (!mailLimiter.allow(clientKey(request, email))) throw tooMany();
    const found = await ctx.db.query<{ id: string }>("select id from users where email = $1 and password_hash is not null and email_verified_at is not null", [email]);
    const user = found.rows[0];
    if (user !== undefined) {
      try {
        const token: string = await issueToken(ctx.db, user.id, "reset_password", ctx.now());
        await ctx.mailer.send({ to: email, subject: "Reset your MATCH password", text: `Use this link to choose a new password:\n${ctx.config.webBaseUrl}/reset-password#token=${token}\n\nThe link works once and expires in 1 hour. If you did not ask for this, ignore this message.` });
      } catch (error: unknown) { request.log.error({ err: error }, "Could not send reset e-mail"); }
    }
    return { status: "accepted" };
  });

  app.post("/auth/reset-password", async (request) => {
    const body = z.object({ token: tokenSchema, password: passwordSchema }).parse(request.body);
    const hash: string = await hashPassword(body.password);
    await ctx.db.tx(async (db): Promise<void> => {
      const userId: string = await consumeToken(db, body.token, "reset_password", ctx.now());
      await db.query("update users set password_hash = $2 where id = $1", [userId, hash]);
      await db.query("delete from sessions where user_id = $1", [userId]);   // a reset signs out every device
    });
    return { status: "password_updated" };
  });

  app.post("/auth/activate-contributor", async (request) => {
    const body = z.object({ token: tokenSchema, password: passwordSchema }).parse(request.body);
    const hash: string = await hashPassword(body.password);
    await ctx.db.tx(async (db): Promise<void> => {
      const userId: string = await consumeToken(db, body.token, "activate_contributor", ctx.now());
      // Creating a password can never grant approval: the invitation only exists for requests an admin approved.
      const approved = await db.query("select 1 from contributor_requests where user_id = $1 and status = 'approved'", [userId]);
      if (!approved.rowCount) throw forbidden("This contributor request has not been approved.");
      await db.query("update users set password_hash = $2, email_verified_at = coalesce(email_verified_at, $3) where id = $1", [userId, hash, ctx.now()]);
    });
    return { status: "activated" };
  });

  // --- Contributor access requests (public form; the browser is identified by a signed, HttpOnly cookie) ---
  app.post("/contributors/access-requests", async (request, reply) => {
    if (!signUpLimiter.allow(clientKey(request, "contributor"))) throw tooMany();
    const body = z.object({
      organization: z.string().trim().min(2).max(160),
      email: emailSchema,
      affiliation: z.string().trim().min(2).max(300),
      proofUrl: z.url({ protocol: /^https$/, hostname: z.regexes.domain }).max(500),
    }).parse(request.body);
    const exists = await ctx.db.query("select 1 from users where email = $1", [body.email]);
    if (exists.rowCount) throw conflict("An account already exists for this email.");
    let id: string;
    try {
      const created = await ctx.db.query<{ id: string }>("insert into contributor_requests (organization, email, affiliation, proof_url) values ($1, $2, $3, $4) returning id", [body.organization, body.email, body.affiliation, body.proofUrl]);
      id = created.rows[0]!.id;
    } catch (error: unknown) {
      if ((error as { code?: string }).code === "23505") throw conflict("An access request already exists for this email.");
      throw error;
    }
    void reply.setCookie(ACCESS_COOKIE, `${id}.${sign(ctx.config.cookieSecret, id)}`, { ...sessionCookieOptions(ctx), maxAge: 30 * 86_400 });
    return reply.status(201).send({ status: "pending" });
  });

  app.get("/contributors/access-request", async (request) => {
    const raw: string | undefined = request.cookies[ACCESS_COOKIE];
    const [id, signature] = raw?.split(".") ?? [];
    if (!id || !signature || !safeEqual(signature, sign(ctx.config.cookieSecret, id))) throw notFound("No contributor access request was found in this browser.");
    const found = await ctx.db.query<{ status: string }>("select status from contributor_requests where id = $1", [id]);
    const row = found.rows[0];
    if (row === undefined) throw notFound("No contributor access request was found in this browser.");
    return { status: row.status };
  });

  // --- Account deletion (privacy promise in the proposal: users can delete their account and data at any time) ---
  app.delete("/me", async (request, reply) => {
    const session = await requireSession(ctx, request);
    await ctx.db.query("delete from users where id = $1", [session.userId]);
    await endSession(ctx, request, reply);
    return reply.status(204).send();
  });

}
