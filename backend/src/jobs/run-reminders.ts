import { loadConfig } from "../config";
import { createDb } from "../db/db";
import { createLogMailer, createResendMailer } from "../lib/mailer";
import { runDailyReminders } from "../modules/reminders";

// Entry point for schedulers that run a command instead of calling the HTTP endpoint (e.g. a Railway/Render cron job): `npm run reminders`.
const config = loadConfig();
const db = createDb(config.databaseUrl, config.production);
const mailer = config.resendApiKey === null ? createLogMailer() : createResendMailer(config.resendApiKey, config.mailFrom);
try {
  const run = await runDailyReminders({ config, db, mailer, fetchImpl: fetch, now: (): Date => new Date() });
  console.log(JSON.stringify(run));
  if (run.failed > 0) process.exitCode = 1;
} finally {
  await db.close();
}
