import { buildApp } from "./app";
import { loadConfig } from "./config";
import { createDb } from "./db/db";
import { migrate } from "./db/migrate";
import { createLogMailer, createResendMailer } from "./lib/mailer";

const config = loadConfig();
const db = createDb(config.databaseUrl, config.production);
await migrate(db);
const mailer = config.resendApiKey === null ? createLogMailer() : createResendMailer(config.resendApiKey, config.mailFrom);
const app = await buildApp({ config, db, mailer });

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, (): void => { void app.close().then((): Promise<void> => db.close()).then((): never => process.exit(0)); });
}
await app.listen({ port: config.port, host: "0.0.0.0" });
