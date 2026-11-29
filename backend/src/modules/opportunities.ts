import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Ctx } from "../app";
import type { Queryable } from "../db/db";
import { daysBetween, todayInAppZone } from "../lib/dates";
import { notFound } from "../lib/errors";
import { requireSession } from "../lib/session";
import { checkEligibility } from "./rule-engine";
import { getProfile, toEngineProfile } from "./profile";
import type { EligibilityResult, EngineRequirement } from "./rule-engine";

// M2 — opportunity data (read side). The write side is M8 (contributor.ts); status changes happen only there.

export type Lifecycle = "open" | "closed" | "results";
export type OpportunityRow = {
  id: string; title: string; type: "scholarship" | "competition"; listing_type: "application" | "results"; organizer: string; description: string;
  poster_url: string | null; deadline: Date; deadline_date: string; source_url: string | null; status: "draft" | "published"; is_team: boolean;
  team_min: number | null; team_max: number | null; created_by: string | null; confirmed_by: string | null; last_confirmed_at: Date | null;
};

export const opportunityColumns = `o.id, o.title, o.type, o.listing_type, o.organizer, o.description, o.poster_url, o.deadline,
  to_char((o.deadline at time zone 'Asia/Jakarta')::date, 'YYYY-MM-DD') as deadline_date, o.source_url, o.status, o.is_team, o.team_min, o.team_max,
  o.created_by, o.confirmed_by, o.last_confirmed_at`;

export function lifecycleOf(row: Pick<OpportunityRow, "listing_type" | "deadline_date">, today: string): Lifecycle {
  return row.listing_type === "results" ? "results" : row.deadline_date >= today ? "open" : "closed";
}

/** Contract #4 shape (+ the display fields the frontend needs). */
export function serializeOpportunity(row: OpportunityRow, today: string): Record<string, unknown> {
  const lastConfirmedDate: string | null = row.last_confirmed_at === null ? null : todayInAppZone(row.last_confirmed_at);
  return {
    id: row.id, title: row.title, type: row.type, listingType: row.listing_type, organizer: row.organizer, description: row.description, posterUrl: row.poster_url,
    deadline: row.deadline.toISOString(), deadlineDate: row.deadline_date, lifecycle: lifecycleOf(row, today), daysUntilDeadline: daysBetween(row.deadline_date, today),
    sourceUrl: row.source_url, lastConfirmedAt: row.last_confirmed_at?.toISOString() ?? null,
    needsSourceReview: lastConfirmedDate === null || daysBetween(today, lastConfirmedDate) > 30,   // "not confirmed recently" state in Appendix A
    isTeam: row.is_team, teamMin: row.team_min, teamMax: row.team_max, status: row.status,
  };
}

export type RequirementRow = { id: string; type: string; value: unknown; original_text: string };

/** Contract #3 — getRequirements(opportunityId). */
export async function getRequirements(db: Queryable, opportunityId: string): Promise<readonly EngineRequirement[]> {
  const found = await db.query<RequirementRow>("select id, type, value, original_text from requirements where opportunity_id = $1 order by position, id", [opportunityId]);
  return found.rows.map((r: RequirementRow): EngineRequirement => ({ id: r.id, type: r.type, value: r.value, originalText: r.original_text }));
}

export type RequiredDocument = Readonly<{ documentTypeId: number; slug: string; name: string; isRequired: boolean }>;

/** Contract #8 — getRequiredDocuments(opportunityId). */
export async function getRequiredDocuments(db: Queryable, opportunityId: string): Promise<readonly RequiredDocument[]> {
  const found = await db.query<{ document_type_id: number; slug: string; name: string; is_required: boolean }>(
    `select od.document_type_id, d.slug, d.name, od.is_required from opportunity_documents od join document_types d on d.id = od.document_type_id
      where od.opportunity_id = $1 order by od.is_required desc, d.name`, [opportunityId]);
  return found.rows.map((r) => ({ documentTypeId: r.document_type_id, slug: r.slug, name: r.name, isRequired: r.is_required }));
}

/** Contract #4 — getOpportunity(id). Drafts are invisible unless `includeDrafts` (M8 callers). */
export async function getOpportunity(db: Queryable, id: string, includeDrafts = false): Promise<OpportunityRow | null> {
  const found = await db.query<OpportunityRow>(`select ${opportunityColumns} from opportunities o where o.id = $1 ${includeDrafts ? "" : "and o.status = 'published'"}`, [id]);
  return found.rows[0] ?? null;
}

export async function loadEligibility(db: Queryable, userId: string, opportunityId: string): Promise<EligibilityResult> {
  const [profile, requirements, saved] = await Promise.all([
    getProfile(db, userId),
    getRequirements(db, opportunityId),
    db.query<{ team_size: number | null }>("select team_size from saved_applications where user_id = $1 and opportunity_id = $2", [userId, opportunityId]),
  ]);
  return checkEligibility(requirements, toEngineProfile(profile), { teamSize: saved.rows[0]?.team_size ?? null });
}

const uuid = z.uuid();

export function registerOpportunityRoutes(app: FastifyInstance, ctx: Ctx): void {
  app.get("/document-types", async (request) => {
    await requireSession(ctx, request);
    const found = await ctx.db.query<{ id: number; slug: string; name: string; description: string }>("select id, slug, name, description from document_types order by name");
    return { documentTypes: found.rows.map((r) => ({ id: r.id, slug: r.slug, name: r.name, description: r.description })) };
  });

  /** Contract #4 — listOpportunities(filter). Only published items are returned here. */
  app.get("/opportunities", async (request) => {
    const session = await requireSession(ctx, request);
    const query = z.object({ type: z.enum(["scholarship", "competition"]).optional(), lifecycle: z.enum(["open", "closed", "results"]).optional(), q: z.string().trim().max(100).optional() }).parse(request.query);
    const today: string = todayInAppZone(ctx.now());
    const found = await ctx.db.query<OpportunityRow & { saved_id: string | null; saved_status: string | null }>(
      `select ${opportunityColumns}, sa.id as saved_id, sa.status as saved_status
         from opportunities o left join saved_applications sa on sa.opportunity_id = o.id and sa.user_id = $1
        where o.status = 'published' and ($2::opportunity_type is null or o.type = $2)
          and ($3::text is null or o.title ilike '%' || $3 || '%' or o.organizer ilike '%' || $3 || '%')
        order by o.deadline asc`,
      [session.userId, query.type ?? null, query.q ?? null],
    );
    const items = found.rows.filter((row): boolean => query.lifecycle === undefined || lifecycleOf(row, today) === query.lifecycle)
      .map((row) => ({ ...serializeOpportunity(row, today), savedId: row.saved_id, savedStatus: row.saved_status }));
    return { opportunities: items };
  });

  app.get("/opportunities/:id", async (request) => {
    const session = await requireSession(ctx, request);
    const { id } = z.object({ id: uuid }).parse(request.params);
    const row: OpportunityRow | null = await getOpportunity(ctx.db, id);
    if (row === null) throw notFound("This opportunity was not found.");
    const [requirements, documents, saved] = await Promise.all([
      getRequirements(ctx.db, id), getRequiredDocuments(ctx.db, id),
      ctx.db.query<{ id: string; status: string }>("select id, status from saved_applications where user_id = $1 and opportunity_id = $2", [session.userId, id]),
    ]);
    return {
      opportunity: { ...serializeOpportunity(row, todayInAppZone(ctx.now())), savedId: saved.rows[0]?.id ?? null, savedStatus: saved.rows[0]?.status ?? null },
      requirements: requirements.map((r: EngineRequirement) => ({ id: r.id, type: r.type, value: r.value, originalText: r.originalText })),
      documents,
    };
  });

  /** Contract #5 — checkEligibility(userId, opportunityId). Read-only. */
  app.get("/opportunities/:id/eligibility", async (request) => {
    const session = await requireSession(ctx, request, ["student"]);
    const { id } = z.object({ id: uuid }).parse(request.params);
    if (await getOpportunity(ctx.db, id) === null) throw notFound("This opportunity was not found.");
    return await loadEligibility(ctx.db, session.userId, id);
  });
}
