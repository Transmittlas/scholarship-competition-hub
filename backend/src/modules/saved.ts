import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Ctx } from "../app";
import type { Queryable } from "../db/db";
import { todayInAppZone } from "../lib/dates";
import { notFound, unprocessable } from "../lib/errors";
import { requireSession } from "../lib/session";
import { getClashes, registerClashRoutes } from "./clashes";
import { lifecycleOf, opportunityColumns, serializeOpportunity } from "./opportunities";
import type { OpportunityRow } from "./opportunities";
import { computeReadiness } from "./readiness";

// M4 — personal board (saved_applications).

type SavedRow = OpportunityRow & { saved_id: string; saved_status: "saved" | "submitted"; note: string; team_size: number | null; saved_at: Date };
const savedSelect = `select ${opportunityColumns}, sa.id as saved_id, sa.status as saved_status, sa.note, sa.team_size, sa.created_at as saved_at
  from saved_applications sa join opportunities o on o.id = sa.opportunity_id`;

export type SavedApplication = Readonly<{ id: string; opportunityId: string; status: "saved" | "submitted"; note: string; teamSize: number | null; savedAt: string }>;
const toSaved = (row: { saved_id: string; id: string; saved_status: "saved" | "submitted"; note: string; team_size: number | null; saved_at: Date }): SavedApplication =>
  ({ id: row.saved_id, opportunityId: row.id, status: row.saved_status, note: row.note, teamSize: row.team_size, savedAt: row.saved_at.toISOString() });

/** Contract #6 — listSaved(userId). Only published opportunities appear; unpublished ones disappear from the board. */
export async function listSaved(db: Queryable, userId: string): Promise<readonly SavedRow[]> {
  const found = await db.query<SavedRow>(`${savedSelect} where sa.user_id = $1 and o.status = 'published' order by o.deadline asc`, [userId]);
  return found.rows;
}

async function loadOwned(db: Queryable, userId: string, savedId: string): Promise<SavedRow> {
  const found = await db.query<SavedRow>(`${savedSelect} where sa.id = $1 and sa.user_id = $2`, [savedId, userId]);
  const row: SavedRow | undefined = found.rows[0];
  if (row === undefined) throw notFound("This item is not on your board.");   // other users' items look identical to missing ones
  return row;
}

export function registerSavedRoutes(app: FastifyInstance, ctx: Ctx): void {
  app.get("/me/saved", async (request) => {
    const session = await requireSession(ctx, request, ["student"]);
    const today: string = todayInAppZone(ctx.now());
    const rows = await listSaved(ctx.db, session.userId);
    const items = await Promise.all(rows.map(async (row: SavedRow) => {
      const readiness = await computeReadiness(ctx.db, session.userId, row, today);
      return {
        ...toSaved(row), opportunity: serializeOpportunity(row, today),
        checklist: { done: readiness.checklist.done, total: readiness.checklist.total, percent: readiness.checklist.percent },
        readiness: { percent: readiness.percent, ready: readiness.ready, eligibility: readiness.eligibility.overall },
      };
    }));
    return { items, clashes: await getClashes(ctx.db, session.userId, today) };
  });

  /** Contract #7 — saveOpportunity. Idempotent: saving twice returns the same row (200 instead of 201). */
  app.post("/me/saved", async (request, reply) => {
    const session = await requireSession(ctx, request, ["student"]);
    const { opportunityId } = z.object({ opportunityId: z.uuid() }).strict().parse(request.body);
    const found = await ctx.db.query<OpportunityRow>(`select ${opportunityColumns} from opportunities o where o.id = $1 and o.status = 'published'`, [opportunityId]);
    const opportunity: OpportunityRow | undefined = found.rows[0];
    if (opportunity === undefined) throw notFound("This opportunity was not found.");
    if (lifecycleOf(opportunity, todayInAppZone(ctx.now())) !== "open") throw unprocessable("Only open applications can be saved.");
    const upsert = await ctx.db.query<{ id: string; status: "saved" | "submitted"; note: string; team_size: number | null; created_at: Date; inserted: boolean }>(
      `insert into saved_applications (user_id, opportunity_id) values ($1, $2)
       on conflict (user_id, opportunity_id) do update set updated_at = saved_applications.updated_at
       returning id, status, note, team_size, created_at, (xmax = 0) as inserted`, [session.userId, opportunityId]);
    const row = upsert.rows[0]!;
    return reply.status(row.inserted ? 201 : 200).send({ saved: toSaved({ saved_id: row.id, id: opportunityId, saved_status: row.status, note: row.note, team_size: row.team_size, saved_at: row.created_at }) });
  });

  app.patch("/me/saved/:id", async (request) => {
    const session = await requireSession(ctx, request, ["student"]);
    const { id } = z.object({ id: z.uuid() }).parse(request.params);
    const patch = z.object({ status: z.enum(["saved", "submitted"]).optional(), note: z.string().max(5000).optional(), teamSize: z.number().int().min(0).max(50).nullable().optional() }).strict().parse(request.body);
    const current: SavedRow = await loadOwned(ctx.db, session.userId, id);
    if (patch.teamSize !== undefined && patch.teamSize !== null && !current.is_team) throw unprocessable("This opportunity does not require a team.");
    await ctx.db.query(
      `update saved_applications set status = coalesce($3::saved_status, status), note = coalesce($4, note),
         team_size = case when $5::boolean then $6::smallint else team_size end, updated_at = now() where id = $1 and user_id = $2`,
      [id, session.userId, patch.status ?? null, patch.note ?? null, patch.teamSize !== undefined, patch.teamSize ?? null]);
    return { saved: toSaved(await loadOwned(ctx.db, session.userId, id)) };
  });

  app.delete("/me/saved/:id", async (request, reply) => {
    const session = await requireSession(ctx, request, ["student"]);
    const { id } = z.object({ id: z.uuid() }).parse(request.params);
    await ctx.db.query("delete from saved_applications where id = $1 and user_id = $2", [id, session.userId]);   // idempotent
    return reply.status(204).send();
  });

  registerClashRoutes(app, ctx);
}
