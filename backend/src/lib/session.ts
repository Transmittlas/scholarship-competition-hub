import type { FastifyReply, FastifyRequest } from "fastify";
import type { Ctx } from "../app";
import { forbidden, unauthorized } from "./errors";
import { newToken, sha256 } from "./crypto";

export type Role = "student" | "contributor" | "admin";
export type Session = Readonly<{ userId: string; role: Role }>;

export const SESSION_COOKIE = "match_session";
const SESSION_DAYS = 7;

function cookieOptions(ctx: Ctx): { httpOnly: true; secure: boolean; sameSite: "none" | "lax"; path: "/" } {
  // Production: web and API are different sites, so the cookie must be SameSite=None; Secure to be sent with fetch(credentials: "include").
  return { httpOnly: true, secure: ctx.config.production, sameSite: ctx.config.production ? "none" : "lax", path: "/" };
}

export async function startSession(ctx: Ctx, reply: FastifyReply, userId: string): Promise<void> {
  const token: string = newToken();
  const expires: Date = new Date(ctx.now().getTime() + SESSION_DAYS * 86_400_000);
  await ctx.db.query("insert into sessions (token_hash, user_id, expires_at) values ($1, $2, $3)", [sha256(token), userId, expires]);
  void reply.setCookie(SESSION_COOKIE, token, { ...cookieOptions(ctx), expires });
}

export async function endSession(ctx: Ctx, request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const token: string | undefined = request.cookies[SESSION_COOKIE];
  if (token) await ctx.db.query("delete from sessions where token_hash = $1", [sha256(token)]);
  void reply.clearCookie(SESSION_COOKIE, cookieOptions(ctx));
}

/** Contract #2 — getSession(). Every protected endpoint goes through requireSession(). */
export async function getSession(ctx: Ctx, request: FastifyRequest): Promise<Session | null> {
  const token: string | undefined = request.cookies[SESSION_COOKIE];
  if (!token) return null;
  const found = await ctx.db.query<{ user_id: string; role: Role }>(
    `select s.user_id, u.role from sessions s join users u on u.id = s.user_id
      where s.token_hash = $1 and s.expires_at > $2 and u.email_verified_at is not null and u.password_hash is not null`,
    [sha256(token), ctx.now()],
  );
  const row = found.rows[0];
  return row === undefined ? null : { userId: row.user_id, role: row.role };
}

export async function requireSession(ctx: Ctx, request: FastifyRequest, roles?: readonly Role[]): Promise<Session> {
  const session: Session | null = await getSession(ctx, request);
  if (session === null) throw unauthorized();
  if (roles !== undefined && !roles.includes(session.role)) throw forbidden();
  return session;
}

export function sessionCookieOptions(ctx: Ctx): ReturnType<typeof cookieOptions> { return cookieOptions(ctx); }
