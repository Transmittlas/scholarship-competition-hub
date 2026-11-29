import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Ctx } from "../app";
import { todayInAppZone } from "../lib/dates";
import { notFound } from "../lib/errors";
import { requireSession } from "../lib/session";
import { getOpportunity } from "./opportunities";
import { computeReadiness, loadChecklist } from "./readiness";

// M5 — document checklist. One shared student_documents flag ticks every checklist that needs that document type.

export function registerChecklistRoutes(app: FastifyInstance, ctx: Ctx): void {
  app.get("/me/documents", async (request) => {
    const session = await requireSession(ctx, request, ["student"]);
    const found = await ctx.db.query<{ id: number; slug: string; name: string; description: string; is_ready: boolean | null }>(
      `select d.id, d.slug, d.name, d.description, sd.is_ready from document_types d
         left join student_documents sd on sd.document_type_id = d.id and sd.user_id = $1 order by d.name`, [session.userId]);
    return { documents: found.rows.map((r) => ({ documentTypeId: r.id, slug: r.slug, name: r.name, description: r.description, isReady: r.is_ready === true })) };
  });

  /** Contract #10 — setDocumentReady. Records only the flag, never a file. */
  app.put("/me/documents/:documentTypeId", async (request) => {
    const session = await requireSession(ctx, request, ["student"]);
    const { documentTypeId } = z.object({ documentTypeId: z.coerce.number().int().positive().max(32767) }).parse(request.params);
    const { isReady } = z.object({ isReady: z.boolean() }).strict().parse(request.body);
    const exists = await ctx.db.query("select 1 from document_types where id = $1", [documentTypeId]);
    if (!exists.rowCount) throw notFound("Unknown document type.");
    await ctx.db.query(
      `insert into student_documents (user_id, document_type_id, is_ready) values ($1, $2, $3)
       on conflict (user_id, document_type_id) do update set is_ready = excluded.is_ready, updated_at = now()`, [session.userId, documentTypeId, isReady]);
    return { updated: true };
  });

  /** Contract #9 — getChecklist, addressed by saved item id (board) ... */
  app.get("/me/saved/:id/checklist", async (request) => {
    const session = await requireSession(ctx, request, ["student"]);
    const { id } = z.object({ id: z.uuid() }).parse(request.params);
    const found = await ctx.db.query<{ opportunity_id: string }>("select opportunity_id from saved_applications where id = $1 and user_id = $2", [id, session.userId]);
    const row = found.rows[0];
    if (row === undefined) throw notFound("This item is not on your board.");
    return await loadChecklist(ctx.db, session.userId, row.opportunity_id);
  });

  /** ... and by opportunity id (frontend route /opportunities/[id]/checklist). */
  app.get("/opportunities/:id/checklist", async (request) => {
    const session = await requireSession(ctx, request, ["student"]);
    const { id } = z.object({ id: z.uuid() }).parse(request.params);
    if (await getOpportunity(ctx.db, id) === null) throw notFound("This opportunity was not found.");
    return await loadChecklist(ctx.db, session.userId, id);
  });

  /** Readiness meter + "ready to submit" state (Final Day task 2). */
  app.get("/opportunities/:id/readiness", async (request) => {
    const session = await requireSession(ctx, request, ["student"]);
    const { id } = z.object({ id: z.uuid() }).parse(request.params);
    const opportunity = await getOpportunity(ctx.db, id);
    if (opportunity === null) throw notFound("This opportunity was not found.");
    return await computeReadiness(ctx.db, session.userId, opportunity, todayInAppZone(ctx.now()));
  });
}
