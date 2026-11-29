import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Ctx } from "../app";
import { conflict, notFound } from "../lib/errors";
import { requireSession } from "../lib/session";
import { approvalLink, issueToken } from "./auth";

// Admin side of the contributor onboarding: approve (creates the account + invitation e-mail) or reject a request.

type RequestRow = { id: string; organization: string; email: string; affiliation: string; proof_url: string; status: string; created_at: Date };

export function registerAdminRoutes(app: FastifyInstance, ctx: Ctx): void {
  app.get("/admin/contributor-requests", async (request) => {
    await requireSession(ctx, request, ["admin"]);
    const { status } = z.object({ status: z.enum(["pending", "approved", "rejected"]).default("pending") }).parse(request.query);
    const found = await ctx.db.query<RequestRow>("select id, organization, email, affiliation, proof_url, status, created_at from contributor_requests where status = $1 order by created_at", [status]);
    return { requests: found.rows.map((r) => ({ id: r.id, organization: r.organization, email: r.email, affiliation: r.affiliation, proofUrl: r.proof_url, status: r.status, createdAt: r.created_at.toISOString() })) };
  });

  app.post("/admin/contributor-requests/:id/approve", async (request) => {
    const admin = await requireSession(ctx, request, ["admin"]);
    const { id } = z.object({ id: z.uuid() }).parse(request.params);
    const { email, token } = await ctx.db.tx(async (db) => {
      const found = await db.query<{ email: string; status: string }>("select email, status from contributor_requests where id = $1 for update", [id]);
      const row = found.rows[0];
      if (row === undefined) throw notFound("Request not found.");
      if (row.status !== "pending") throw conflict(`This request is already ${row.status}.`);
      const taken = await db.query("select 1 from users where email = $1", [row.email]);
      if (taken.rowCount) throw conflict("An account already exists for this email.");
      const user = await db.query<{ id: string }>("insert into users (email, role, email_verified_at) values ($1, 'contributor', now()) returning id", [row.email]);
      const userId: string = user.rows[0]!.id;
      await db.query("update contributor_requests set status = 'approved', user_id = $2, reviewed_by = $3, reviewed_at = now() where id = $1", [id, userId, admin.userId]);
      return { email: row.email, token: await issueToken(db, userId, "activate_contributor", ctx.now()) };
    });
    await ctx.mailer.send({ to: email, subject: "Your MATCH contributor access was approved", text: `Your contributor request was approved.\n\nCreate your password here:\n${approvalLink(ctx, token)}\n\nThe link works once and expires in 7 days.` });
    return { status: "approved" };
  });

  app.post("/admin/contributor-requests/:id/reject", async (request) => {
    const admin = await requireSession(ctx, request, ["admin"]);
    const { id } = z.object({ id: z.uuid() }).parse(request.params);
    const done = await ctx.db.query("update contributor_requests set status = 'rejected', reviewed_by = $2, reviewed_at = now() where id = $1 and status = 'pending'", [id, admin.userId]);
    if (!done.rowCount) throw conflict("This request is not pending.");
    return { status: "rejected" };
  });
}
