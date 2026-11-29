export type Config = Readonly<{
  port: number;
  production: boolean;
  webOrigins: readonly string[];
  webBaseUrl: string;
  databaseUrl: string;
  cookieSecret: string;
  cronSecret: string | null;
  resendApiKey: string | null;
  mailFrom: string;
  geminiApiKey: string | null;
  geminiModel: string;
}>;

function required(env: NodeJS.ProcessEnv, name: string): string {
  const value: string | undefined = env[name];
  if (value === undefined || value.trim() === "") throw new Error(`Missing required environment variable ${name}`);
  return value.trim();
}

function optional(env: NodeJS.ProcessEnv, name: string): string | null {
  const value: string | undefined = env[name]?.trim();
  return value === undefined || value === "" ? null : value;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const production: boolean = env.NODE_ENV === "production";
  const cookieSecret: string = required(env, "COOKIE_SECRET");
  if (production && cookieSecret.length < 32) throw new Error("COOKIE_SECRET must be at least 32 characters in production");
  const cronSecret: string | null = optional(env, "CRON_SECRET");
  if (production && cronSecret === null) throw new Error("CRON_SECRET is required in production");
  return {
    port: Number(env.PORT ?? 4000),
    production,
    webOrigins: required(env, "WEB_ORIGINS").split(",").map((origin: string): string => origin.trim().replace(/\/$/, "")).filter(Boolean),
    webBaseUrl: required(env, "WEB_BASE_URL").replace(/\/$/, ""),
    databaseUrl: required(env, "DATABASE_URL"),
    cookieSecret,
    cronSecret,
    resendApiKey: optional(env, "RESEND_API_KEY"),
    mailFrom: env.MAIL_FROM?.trim() || "MATCH <no-reply@example.com>",
    geminiApiKey: optional(env, "GEMINI_API_KEY"),
    geminiModel: env.GEMINI_MODEL?.trim() || "gemini-2.5-flash",
  };
}
