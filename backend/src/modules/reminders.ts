import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Ctx } from "../app";
import { todayInAppZone } from "../lib/dates";
import { safeEqual } from "../lib/crypto";
import { HttpError, notFound, unauthorized } from "../lib/errors";
import { requireSession } from "../lib/session";
import { computeReadiness } from "./readiness";
import type { OpportunityRow } from "./opportunities";
import { opportunityColumns } from "./opportunities";

// M7 — daily reminder job (7, 3 and 1 day before the deadline) + in-app notifications.

export type SentReminder = Readonly<{ savedApplicationId: string; daysBefore: 7 | 3 | 1 }>;
export type ReminderRun = Readonly<{ date: string; sent: readonly SentReminder[]; failed: number; skipped: number }>;

type Candidate = OpportunityRow & { saved_id: string; user_id: string; email: string; days_before: number; remind_7: boolean | null; remind_3: boolean | null; remind_1: boolean | null };

const dayWords = (days: number): string => (days === 1 ? "tomorrow" : `in ${days} days`);

/**
 * Contract #12 — runDailyReminders(). Picks saved (not submitted) items due in 7, 3 or 1 day that are not ready yet
 * and are not hopeless (eligibility "not_eligible" is skipped). Idempotent: reminder_log has a unique (item, days_before),
 * so running the job twice on the same day — or re-running after a crash — never sends the same reminder twice.
 */
export async function runDailyReminders(ctx: Ctx, today: string = todayInAppZone(ctx.now())): Promise<ReminderRun> {
  const found = await ctx.db.query<Candidate>(
    `select ${opportunityColumns}, sa.id as saved_id, sa.user_id, u.email, ((o.deadline at time zone 'Asia/Jakarta')::date - $1::date) as days_before,
            p.remind_7, p.remind_3, p.remind_1
       from saved_applications sa join opportunities o on o.id = sa.opportunity_id join users u on u.id = sa.user_id left join profiles p on p.user_id = sa.user_id
      where sa.status = 'saved' and o.status = 'published' and o.listing_type = 'application'
        and ((o.deadline at time zone 'Asia/Jakarta')::date - $1::date) in (7, 3, 1)`, [today]);
  const sent: SentReminder[] = [];
  let failed = 0;
  let skipped = 0;

  for (const item of found.rows) {
    const days = Number(item.days_before) as 7 | 3 | 1;
    const wanted: boolean = (days === 7 ? item.remind_7 : days === 3 ? item.remind_3 : item.remind_1) ?? true;
    if (!wanted) { skipped += 1; continue; }
    const readiness = await computeReadiness(ctx.db, item.user_id, item, today);
    if (readiness.ready || readiness.eligibility.overall === "not_eligible") { skipped += 1; continue; }

    // Claim first (unique constraint), then send. If sending fails the claim is released again so the next run retries it.
    const claim = await ctx.db.tx(async (db): Promise<number | null> => {
      const logged = await db.query<{ id: string }>("insert into reminder_log (saved_application_id, days_before) values ($1, $2) on conflict do nothing returning id", [item.saved_id, days]);
      const logId: string | undefined = logged.rows[0]?.id;
      if (logId === undefined) return null;
      const missing: string = readiness.checklist.items.filter((d): boolean => d.isRequired && !d.isReady).map((d): string => d.name).join(", ");
      await db.query("insert into notifications (user_id, title, body, link, reminder_log_id) values ($1, $2, $3, $4, $5)",
        [item.user_id, `${item.title} is due ${dayWords(days)}`, missing ? `Still missing: ${missing}.` : "Check the requirements marked unknown before you submit.", `/opportunities/${item.id}/readiness`, logId]);
      return Number(logId);
    });
    if (claim === null) { skipped += 1; continue; }

    try {
      const missingDocs: string = readiness.checklist.items.filter((d): boolean => d.isRequired && !d.isReady).map((d): string => `  - ${d.name}`).join("\n");
      await ctx.mailer.send({
        to: item.email,
        subject: `${item.title} is due ${dayWords(days)}`,
        text: `Hi,\n\n"${item.title}" closes on ${item.deadline_date} (${dayWords(days)}).\n\n${missingDocs ? `Documents you still need:\n${missingDocs}\n` : "Some requirements are still marked unknown. Please check them yourself.\n"}\nOpen your board: ${ctx.config.webBaseUrl}/opportunities/${item.id}/readiness\nOfficial announcement: ${item.source_url ?? "—"}\n\nYou receive this because you saved the opportunity on MATCH. Change reminders in Settings.`,
      });
      sent.push({ savedApplicationId: item.saved_id, daysBefore: days });
    } catch (error: unknown) {
      // Release the claim (the notification goes with it via ON DELETE CASCADE) so the next run can retry this reminder.
      await ctx.db.query("delete from reminder_log where id = $1", [claim]);
      failed += 1;
      console.error("Reminder e-mail failed", { savedApplicationId: item.saved_id, days, error });
    }
  }
  return { date: today, sent, failed, skipped };
}

export function registerReminderRoutes(app: FastifyInstance, ctx: Ctx): void {
  // Vercel Cron calls with GET and `Authorization: Bearer $CRON_SECRET`; Supabase pg_cron / other schedulers can use POST.
  const handler = async (request: { headers: Record<string, string | string[] | undefined> }): Promise<ReminderRun> => {
    const secret: string | null = ctx.config.cronSecret;
    if (secret === null) throw new HttpError(503, "cron_disabled", "CRON_SECRET is not configured.");
    const header = request.headers.authorization;
    if (typeof header !== "string" || !header.startsWith("Bearer ") || !safeEqual(header.slice(7), secret)) throw unauthorized();
    return await runDailyReminders(ctx);
  };
  app.get("/internal/jobs/daily-reminders", handler);
  app.post("/internal/jobs/daily-reminders", handler);

  app.get("/me/notifications", async (request) => {
    const session = await requireSession(ctx, request, ["student"]);
    const found = await ctx.db.query<{ id: string; title: string; body: string; link: string | null; read_at: Date | null; created_at: Date }>(
      "select id, title, body, link, read_at, created_at from notifications where user_id = $1 order by created_at desc limit 100", [session.userId]);
    return { unread: found.rows.filter((r) => r.read_at === null).length, notifications: found.rows.map((r) => ({ id: r.id, title: r.title, body: r.body, link: r.link, read: r.read_at !== null, createdAt: r.created_at.toISOString() })) };
  });

  app.post("/me/notifications/read-all", async (request, reply) => {
    const session = await requireSession(ctx, request, ["student"]);
    await ctx.db.query("update notifications set read_at = now() where user_id = $1 and read_at is null", [session.userId]);
    return reply.status(204).send();
  });

  app.post("/me/notifications/:id/read", async (request, reply) => {
    const session = await requireSession(ctx, request, ["student"]);
    const { id } = z.object({ id: z.uuid() }).parse(request.params);
    const done = await ctx.db.query("update notifications set read_at = coalesce(read_at, now()) where id = $1 and user_id = $2", [id, session.userId]);
    if (!done.rowCount) throw notFound("Notification not found.");
    return reply.status(204).send();
  });
}
