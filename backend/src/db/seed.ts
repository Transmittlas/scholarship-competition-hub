import { loadConfig } from "../config";
import { hashPassword } from "../lib/crypto";
import { createDb } from "./db";
import type { Db, Queryable } from "./db";
import { migrate } from "./migrate";

// Seeds document types (idempotent), an optional admin, and — with SEED_DEMO=1 — the FICTIONAL sample opportunities the frontend preview uses.
// Real announcements (Badjatex, GEM, SM ITB scholarship) are entered by a contributor through the API/form, with their real source links.

export const documentTypes: readonly Readonly<{ slug: string; name: string; description: string }>[] = [
  { slug: "transcript", name: "Academic transcript", description: "Latest official transcript." },
  { slug: "studentCard", name: "Student ID card", description: "Scan or photo of your ITB student card." },
  { slug: "statement", name: "Personal statement", description: "Motivation letter or essay." },
  { slug: "proposal", name: "Project proposal", description: "Proposal for the project or idea." },
  { slug: "incomeStatement", name: "Household income statement", description: "Proof of household income." },
];

export async function seedDocumentTypes(db: Queryable): Promise<void> {
  for (const d of documentTypes) {
    await db.query("insert into document_types (slug, name, description) values ($1, $2, $3) on conflict (slug) do nothing", [d.slug, d.name, d.description]);
  }
}

export async function seedAdmin(db: Queryable, email: string, password: string): Promise<void> {
  await db.query(
    `insert into users (email, password_hash, role, email_verified_at) values (lower($1), $2, 'admin', now())
     on conflict (email) do update set role = 'admin', password_hash = excluded.password_hash, email_verified_at = coalesce(users.email_verified_at, now())`,
    [email, await hashPassword(password)]);
}

const day = (offset: number): string => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10) + "T16:59:00+07:00";

export async function seedDemo(db: Queryable, createdBy: string): Promise<void> {
  const demo = [
    { title: "Campus Merit Scholarship", type: "scholarship", organizer: "MATCH sample program", offset: 5, docs: ["transcript", "studentCard", "statement"],
      reqs: [["gpa", { op: ">=", val: 3 }, "GPA at least 3.00"], ["semester", { op: "between", min: 3, max: 8 }, "Semester 3-8"], ["free_text", {}, "Active in a student organization"]] },
    { title: "Student Innovation Challenge", type: "competition", organizer: "MATCH sample competition", offset: 7, docs: ["studentCard", "proposal"], team: [3, 4],
      reqs: [["gpa", { op: ">=", val: 3.4 }, "GPA at least 3.40"], ["team_size", { op: "between", min: 3, max: 4 }, "Teams of 3 to 4"]] },
    { title: "Undergraduate Study Support", type: "scholarship", organizer: "MATCH sample program", offset: 23, docs: ["studentCard", "transcript", "incomeStatement"],
      reqs: [["gpa", { op: ">=", val: 2.75 }, "GPA at least 2.75"], ["income", { op: "<=", val: 5_000_000 }, "Household income at most Rp5,000,000"]] },
    { title: "Research Excellence Award", type: "scholarship", organizer: "MATCH sample program", offset: 18, docs: ["transcript", "proposal"],
      reqs: [["gpa", { op: ">=", val: 3.5 }, "GPA at least 3.50"], ["semester", { op: "between", min: 5, max: 8 }, "Semester 5-8"], ["faculty", { op: "in", val: ["STEI", "FTI"] }, "STEI or FTI"]] },
  ] as const;
  for (const item of demo) {
    const exists = await db.query("select 1 from opportunities where title = $1", [item.title]);
    if (exists.rowCount) continue;
    const team = "team" in item ? item.team : null;
    const created = await db.query<{ id: string }>(
      `insert into opportunities (title, type, organizer, description, deadline, source_url, status, is_team, team_min, team_max, created_by, confirmed_by, last_confirmed_at)
       values ($1, $2, $3, $4, $5, 'https://example.org/sample-announcement', 'published', $6, $7, $8, $9, $9, now()) returning id`,
      [item.title, item.type, item.organizer, "Fictional sample opportunity for demos. Not a real announcement.", day(item.offset), team !== null, team?.[0] ?? null, team?.[1] ?? null, createdBy]);
    const id: string = created.rows[0]!.id;
    for (const [position, [type, value, text]] of item.reqs.entries()) {
      await db.query("insert into requirements (opportunity_id, type, value, original_text, position) values ($1, $2, $3, $4, $5)", [id, type, JSON.stringify(value), text, position]);
    }
    for (const slug of item.docs) {
      await db.query("insert into opportunity_documents (opportunity_id, document_type_id) select $1, id from document_types where slug = $2", [id, slug]);
    }
  }
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop() ?? "")) {
  const config = loadConfig();
  const db: Db = createDb(config.databaseUrl, config.production);
  try {
    await migrate(db);
    await seedDocumentTypes(db);
    const email: string | undefined = process.env.ADMIN_EMAIL?.trim();
    const password: string | undefined = process.env.ADMIN_PASSWORD;
    if (email && password) {
      if (password.length < 12) throw new Error("ADMIN_PASSWORD must be at least 12 characters");
      await seedAdmin(db, email, password);
      console.log(`Admin ready: ${email}`);
      if (process.env.SEED_DEMO === "1") {
        const admin = await db.query<{ id: string }>("select id from users where email = lower($1)", [email]);
        await seedDemo(db, admin.rows[0]!.id);
        console.log("Demo opportunities ready (fictional).");
      }
    }
    console.log("Seed complete.");
  } finally {
    await db.close();
  }
}
