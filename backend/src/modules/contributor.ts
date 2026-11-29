import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Ctx } from "../app";
import type { Queryable } from "../db/db";
import { todayInAppZone } from "../lib/dates";
import { forbidden, notFound, unprocessable } from "../lib/errors";
import { requireSession } from "../lib/session";
import type { Session } from "../lib/session";
import { getOpportunity, getRequiredDocuments, getRequirements, opportunityColumns, serializeOpportunity } from "./opportunities";
import type { OpportunityRow } from "./opportunities";
import { requirementInputSchema } from "./requirements";
import { suggestFields } from "./ai";

// M8 — contributor form. The only writer of opportunities, requirements and opportunity_documents.
// Contract #13: publishing needs source_url, stamps confirmed_by / last_confirmed_at, and is limited to contributor/admin.

const httpsUrl = z.url({ protocol: /^https$/, hostname: z.regexes.domain }).max(1000);

const opportunityInput = z.object({
  title: z.string().trim().min(3).max(200),
  type: z.enum(["scholarship", "competition"]),
  listingType: z.enum(["application", "results"]).default("application"),
  organizer: z.string().trim().max(200).default(""),
  description: z.string().trim().max(5000).default(""),
  posterUrl: httpsUrl.nullable().default(null),
  deadline: z.iso.datetime({ offset: true }),
  sourceUrl: z.union([httpsUrl, z.literal("")]).nullable().default(null),
  isTeam: z.boolean().default(false),
  teamMin: z.number().int().min(1).max(50).nullable().default(null),
  teamMax: z.number().int().min(1).max(50).nullable().default(null),
  requirements: z.array(requirementInputSchema).max(40).default([]),
  documents: z.array(z.object({ documentTypeId: z.number().int().positive(), isRequired: z.boolean().default(true) })).max(30).default([]),
}).strict().superRefine((value, issue): void => {
  if (value.isTeam && (value.teamMin === null || value.teamMax === null || value.teamMin > value.teamMax)) issue.addIssue({ code: "custom", message: "Team competitions need teamMin <= teamMax.", path: ["teamMin"] });
  if (new Set(value.documents.map((d) => d.documentTypeId)).size !== value.documents.length) issue.addIssue({ code: "custom", message: "Each document type can be listed once.", path: ["documents"] });
});
type OpportunityInput = z.infer<typeof opportunityInput>;

/** Contributors work on their own items; admins on everything. */
function assertCanEdit(session: Session, row: OpportunityRow): void {
  if (session.role !== "admin" && row.created_by !== session.userId) throw forbidden("You can only change opportunities you created.");
}

async function writeChildren(db: Queryable, id: string, input: OpportunityInput): Promise<void> {
  await db.query("delete from requirements where opportunity_id = $1", [id]);
  await db.query("delete from opportunity_documents where opportunity_id = $1", [id]);
  for (const [position, requirement] of input.requirements.entries()) {
    await db.query("insert into requirements (opportunity_id, type, value, original_text, position) values ($1, $2, $3, $4, $5)", [id, requirement.type, JSON.stringify(requirement.value), requirement.originalText, position]);
  }
  for (const document of input.documents) {
    await db.query("insert into opportunity_documents (opportunity_id, document_type_id, is_required) values ($1, $2, $3)", [id, document.documentTypeId, document.isRequired]);
  }
}

async function fullView(ctx: Ctx, id: string): Promise<Record<string, unknown>> {
  const row: OpportunityRow | null = await getOpportunity(ctx.db, id, true);
  if (row === null) throw notFound("Opportunity not found.");
  const [requirements, documents] = await Promise.all([getRequirements(ctx.db, id), getRequiredDocuments(ctx.db, id)]);
  return { opportunity: serializeOpportunity(row, todayInAppZone(ctx.now())), requirements, documents };
}

async function loadForEdit(ctx: Ctx, session: Session, id: string): Promise<OpportunityRow> {
  const row: OpportunityRow | null = await getOpportunity(ctx.db, id, true);
  if (row === null) throw notFound("Opportunity not found.");
  assertCanEdit(session, row);
  return row;
}

export function registerContributorRoutes(app: FastifyInstance, ctx: Ctx): void {
  const staff = ["contributor", "admin"] as const;
  const idParams = z.object({ id: z.uuid() });

  app.get("/contributor/opportunities", async (request) => {
    const session = await requireSession(ctx, request, staff);
    const found = await ctx.db.query<OpportunityRow>(`select ${opportunityColumns} from opportunities o where ($1 or o.created_by = $2) order by o.updated_at desc`, [session.role === "admin", session.userId]);
    const today: string = todayInAppZone(ctx.now());
    return { opportunities: found.rows.map((row: OpportunityRow) => serializeOpportunity(row, today)) };
  });

  app.get("/contributor/opportunities/:id", async (request) => {
    const session = await requireSession(ctx, request, staff);
    const { id } = idParams.parse(request.params);
    await loadForEdit(ctx, session, id);
    return await fullView(ctx, id);
  });

  /** Contract #13 — createOpportunity(draft). Drafts may be incomplete: sourceUrl can still be empty. */
  app.post("/contributor/opportunities", async (request, reply) => {
    const session = await requireSession(ctx, request, staff);
    const input: OpportunityInput = opportunityInput.parse(request.body);
    const id: string = await ctx.db.tx(async (db): Promise<string> => {
      const created = await db.query<{ id: string }>(
        `insert into opportunities (title, type, listing_type, organizer, description, poster_url, deadline, source_url, is_team, team_min, team_max, created_by)
         values ($1, $2, $3, $4, $5, $6, $7, nullif($8, ''), $9, $10, $11, $12) returning id`,
        [input.title, input.type, input.listingType, input.organizer, input.description, input.posterUrl, input.deadline, input.sourceUrl, input.isTeam, input.isTeam ? input.teamMin : null, input.isTeam ? input.teamMax : null, session.userId]);
      const newId: string = created.rows[0]!.id;
      await writeChildren(db, newId, input).catch(translateForeignKey);
      return newId;
    });
    return reply.status(201).send(await fullView(ctx, id));
  });

  app.put("/contributor/opportunities/:id", async (request) => {
    const session = await requireSession(ctx, request, staff);
    const { id } = idParams.parse(request.params);
    const input: OpportunityInput = opportunityInput.parse(request.body);
    const current: OpportunityRow = await loadForEdit(ctx, session, id);
    if (current.status === "published" && !input.sourceUrl) throw unprocessable("A published opportunity must keep its official source link.");
    await ctx.db.tx(async (db): Promise<void> => {
      await db.query(
        `update opportunities set title = $2, type = $3, listing_type = $4, organizer = $5, description = $6, poster_url = $7, deadline = $8, source_url = nullif($9, ''),
           is_team = $10, team_min = $11, team_max = $12, updated_at = now() where id = $1`,
        [id, input.title, input.type, input.listingType, input.organizer, input.description, input.posterUrl, input.deadline, input.sourceUrl, input.isTeam, input.isTeam ? input.teamMin : null, input.isTeam ? input.teamMax : null]);
      await writeChildren(db, id, input).catch(translateForeignKey);
    });
    return await fullView(ctx, id);
  });

  app.delete("/contributor/opportunities/:id", async (request, reply) => {
    const session = await requireSession(ctx, request, staff);
    const { id } = idParams.parse(request.params);
    const current: OpportunityRow = await loadForEdit(ctx, session, id);
    if (current.status === "published") throw unprocessable("Unpublish the opportunity before deleting it.");
    await ctx.db.query("delete from opportunities where id = $1", [id]);
    return reply.status(204).send();
  });

  /** Contract #13 — publishOpportunity(id). Refused without an official source link; stamps the confirmation. */
  app.post("/contributor/opportunities/:id/publish", async (request) => {
    const session = await requireSession(ctx, request, staff);
    const { id } = idParams.parse(request.params);
    const current: OpportunityRow = await loadForEdit(ctx, session, id);
    if (current.source_url === null || current.source_url.trim() === "") throw unprocessable("An official source link is required before publishing.", { field: "sourceUrl" });
    const requirements = await getRequirements(ctx.db, id);
    const invalid = requirements.filter((r) => !requirementInputSchema.safeParse({ type: r.type, value: r.value, originalText: r.originalText || "x" }).success);
    if (invalid.length) throw unprocessable("Some requirements are malformed.", { requirementIds: invalid.map((r) => r.id) });
    await ctx.db.query("update opportunities set status = 'published', confirmed_by = $2, last_confirmed_at = $3, updated_at = now() where id = $1", [id, session.userId, ctx.now()]);
    return await fullView(ctx, id);
  });

  /** "Confirm" button: re-checks a published item against the source and refreshes last_confirmed_at. */
  app.post("/contributor/opportunities/:id/confirm", async (request) => {
    const session = await requireSession(ctx, request, staff);
    const { id } = idParams.parse(request.params);
    const current: OpportunityRow = await loadForEdit(ctx, session, id);
    if (current.status !== "published") throw unprocessable("Only published opportunities can be re-confirmed. Publish it first.");
    await ctx.db.query("update opportunities set confirmed_by = $2, last_confirmed_at = $3, updated_at = now() where id = $1", [id, session.userId, ctx.now()]);
    return await fullView(ctx, id);
  });

  app.post("/contributor/opportunities/:id/unpublish", async (request) => {
    const session = await requireSession(ctx, request, staff);
    const { id } = idParams.parse(request.params);
    await loadForEdit(ctx, session, id);
    await ctx.db.query("update opportunities set status = 'draft', updated_at = now() where id = $1", [id]);
    return await fullView(ctx, id);
  });

  /** Contract #14 — optional AI helper. Returns a *draft* only; a contributor must review it and press publish. */
  app.post("/contributor/suggest-fields", async (request) => {
    await requireSession(ctx, request, staff);
    const { announcementText } = z.object({ announcementText: z.string().trim().min(20).max(20_000) }).strict().parse(request.body);
    return await suggestFields(ctx, announcementText);
  });
}

function translateForeignKey(error: unknown): never {
  if ((error as { code?: string }).code === "23503") throw unprocessable("Unknown documentTypeId.");
  throw error;
}
