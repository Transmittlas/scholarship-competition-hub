import type { FastifyInstance } from "fastify";
import type { Ctx } from "../app";
import type { Queryable } from "../db/db";
import { daysBetween, todayInAppZone } from "../lib/dates";
import { requireSession } from "../lib/session";
import { getProfile } from "./profile";

// M6 — deadline clash warning. Computed on demand from saved items; nothing is stored (contract #11).

export type Clash = Readonly<{
  a: string; b: string; gapDays: number; suggestFirst: string;
  first: Readonly<{ opportunityId: string; title: string; deadlineDate: string; remainingDocuments: number }>;
  second: Readonly<{ opportunityId: string; title: string; deadlineDate: string; remainingDocuments: number }>;
}>;
type Candidate = { opportunityId: string; title: string; deadlineDate: string; remaining: number };

/** Pure core: two items clash when their deadlines are at most `windowDays` apart; the one with more checklist items left should be started first. */
export function findClashes(items: readonly Candidate[], windowDays: number): readonly Clash[] {
  const sorted: readonly Candidate[] = items.toSorted((x: Candidate, y: Candidate): number => x.deadlineDate.localeCompare(y.deadlineDate) || x.opportunityId.localeCompare(y.opportunityId));
  const clashes: Clash[] = [];
  sorted.forEach((first: Candidate, index: number): void => {
    for (const second of sorted.slice(index + 1)) {
      const gap: number = daysBetween(second.deadlineDate, first.deadlineDate);
      if (gap > windowDays) break;                       // sorted by deadline, so no later item can be closer
      const pick: Candidate = first.remaining >= second.remaining ? first : second;
      const view = (c: Candidate) => ({ opportunityId: c.opportunityId, title: c.title, deadlineDate: c.deadlineDate, remainingDocuments: c.remaining });
      clashes.push({ a: first.opportunityId, b: second.opportunityId, gapDays: gap, suggestFirst: pick.opportunityId, first: view(first), second: view(second) });
    }
  });
  return clashes;
}

/** Contract #11 — getClashes(userId). Submitted items and closed/result listings are left out. */
export async function getClashes(db: Queryable, userId: string, today: string): Promise<readonly Clash[]> {
  const profile = await getProfile(db, userId);
  const found = await db.query<{ opportunity_id: string; title: string; deadline_date: string; total: string; done: string }>(
    `select o.id as opportunity_id, o.title, to_char((o.deadline at time zone 'Asia/Jakarta')::date, 'YYYY-MM-DD') as deadline_date,
            count(od.document_type_id) filter (where od.is_required) as total,
            count(od.document_type_id) filter (where od.is_required and coalesce(sd.is_ready, false)) as done
       from saved_applications sa join opportunities o on o.id = sa.opportunity_id
       left join opportunity_documents od on od.opportunity_id = o.id
       left join student_documents sd on sd.document_type_id = od.document_type_id and sd.user_id = sa.user_id
      where sa.user_id = $1 and sa.status = 'saved' and o.status = 'published' and o.listing_type = 'application'
        and (o.deadline at time zone 'Asia/Jakarta')::date >= $2::date
      group by o.id`, [userId, today]);
  return findClashes(found.rows.map((r): Candidate => ({ opportunityId: r.opportunity_id, title: r.title, deadlineDate: r.deadline_date, remaining: Number(r.total) - Number(r.done) })), profile.clashWindowDays);
}

export function registerClashRoutes(app: FastifyInstance, ctx: Ctx): void {
  app.get("/me/clashes", async (request) => {
    const session = await requireSession(ctx, request, ["student"]);
    return { clashes: await getClashes(ctx.db, session.userId, todayInAppZone(ctx.now())) };
  });
}
