import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runDailyReminders } from "../src/modules/reminders";
import { BASE_NOW, Client, clock, createHarness, deadlineIn, lastMail, newStudent, signInAs, tokenFrom, config } from "./helpers";
import type { Harness } from "./helpers";

let h: Harness;
let admin: Client;
let contributor: Client;
const docIds: Record<string, number> = {};
const opp: Record<string, string> = {};

beforeAll(async () => {
  h = await createHarness();
  admin = await signInAs(h, "admin@itb.ac.id", "correct-horse-battery");
  const docs = await admin.get("/document-types");
  for (const d of docs.body.documentTypes) docIds[d.slug] = d.id;
});
afterAll(async () => { await h.close(); });

const ctx = () => ({ config, db: h.db, mailer: h.mailer, fetchImpl: fetch, now: () => clock.current });

describe("auth (M1)", () => {
  it("rejects non-ITB sign-up and accepts ITB sign-up", async () => {
    const c = new Client(h.app);
    expect((await c.post("/auth/sign-up", { email: "x@gmail.com", password: "longenough1" })).status).toBe(403);
    expect((await c.post("/auth/sign-up", { email: "short@itb.ac.id", password: "short" })).status).toBe(400);
    const ok = await c.post("/auth/sign-up", { email: "Andi@students.itb.ac.id", password: "longenough1" });
    expect(ok.status).toBe(201);
    expect(ok.body).toEqual({ status: "verification_required" });
    expect((await c.post("/auth/sign-up", { email: "andi@students.itb.ac.id", password: "longenough1" })).status).toBe(409);
  });

  it("blocks sign-in until the e-mail is verified; tokens are single-use", async () => {
    const c = new Client(h.app);
    expect((await c.post("/auth/sign-in", { email: "andi@students.itb.ac.id", password: "longenough1" })).status).toBe(403);
    const token = tokenFrom(lastMail(h, "andi@students.itb.ac.id").text);
    expect((await c.post("/auth/verify-email", { token })).body).toEqual({ status: "verified" });
    expect((await c.post("/auth/verify-email", { token })).status).toBe(410);
    expect((await c.post("/auth/verify-email", { token: "x".repeat(30) })).status).toBe(410);
  });

  it("signs in with an HttpOnly cookie, exposes the session, and signs out", async () => {
    const c = new Client(h.app);
    expect((await c.post("/auth/sign-in", { email: "andi@students.itb.ac.id", password: "wrong-password" })).status).toBe(401);
    expect((await c.post("/auth/sign-in", { email: "nobody@itb.ac.id", password: "wrong-password" })).status).toBe(401);
    const res = await c.post("/auth/sign-in", { email: "andi@students.itb.ac.id", password: "longenough1" });
    expect(res.body).toEqual({ status: "authenticated", role: "student" });
    expect(res.cookies[0]).toMatchObject({ name: "match_session", httpOnly: true });
    expect((await c.get("/auth/session")).body).toMatchObject({ role: "student" });
    expect((await c.post("/auth/sign-out")).status).toBe(204);
    expect((await c.get("/auth/session")).status).toBe(401);
  });

  it("password reset: no account enumeration, single use, signs out other devices", async () => {
    const c = new Client(h.app);
    const before = h.mailer.outbox.length;
    expect((await c.post("/auth/forgot-password", { email: "ghost@itb.ac.id" })).body).toEqual({ status: "accepted" });
    expect(h.mailer.outbox.length).toBe(before);
    const device = await signInAs(h, "andi@students.itb.ac.id", "longenough1");
    expect((await c.post("/auth/forgot-password", { email: "andi@students.itb.ac.id" })).body).toEqual({ status: "accepted" });
    const token = tokenFrom(lastMail(h, "andi@students.itb.ac.id").text);
    expect((await c.post("/auth/reset-password", { token, password: "a-brand-new-pass" })).body).toEqual({ status: "password_updated" });
    expect((await c.post("/auth/reset-password", { token, password: "another-new-pass" })).status).toBe(410);
    expect((await device.get("/auth/session")).status).toBe(401);
    expect((await c.post("/auth/sign-in", { email: "andi@students.itb.ac.id", password: "longenough1" })).status).toBe(401);
    expect((await c.post("/auth/sign-in", { email: "andi@students.itb.ac.id", password: "a-brand-new-pass" })).status).toBe(200);
  });

  it("rate limits repeated failed sign-ins (429)", async () => {
    const c = new Client(h.app);
    let last = 0;
    for (let i = 0; i < 12; i += 1) last = (await c.post("/auth/sign-in", { email: "brute@itb.ac.id", password: "nope-nope-nope" })).status;
    expect(last).toBe(429);
  });

  it("rejects state-changing requests from untrusted origins (CSRF)", async () => {
    const evil = new Client(h.app, "https://evil.example");
    expect((await evil.post("/auth/sign-in", { email: "a@itb.ac.id", password: "whatever12" })).status).toBe(403);
  });

  it("replays a retried POST with the same Idempotency-Key and rejects key reuse with a different body", async () => {
    const c = new Client(h.app);
    const key = { "Idempotency-Key": "11111111-1111-4111-8111-111111111111" };
    const first = await c.post("/auth/sign-up", { email: "idem@itb.ac.id", password: "longenough1" }, key);
    const second = await c.post("/auth/sign-up", { email: "idem@itb.ac.id", password: "longenough1" }, key);
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(second.headers["idempotent-replay"]).toBe("true");
    expect((await c.post("/auth/sign-up", { email: "idem2@itb.ac.id", password: "longenough1" }, key)).status).toBe(422);
  });
});

describe("contributor onboarding", () => {
  it("request -> pending -> admin approves -> activate -> sign in", async () => {
    const anon = new Client(h.app);
    const body = { organization: "HMIF", email: "Contrib@hmif.itb.ac.id", affiliation: "Head of external affairs", proofUrl: "https://hmif.itb.ac.id/about" };
    expect((await anon.post("/contributors/access-requests", { ...body, proofUrl: "http://insecure.example" })).status).toBe(400);
    expect((await anon.post("/contributors/access-requests", body)).body).toEqual({ status: "pending" });
    expect((await new Client(h.app).post("/contributors/access-requests", body)).status).toBe(409);
    expect((await anon.get("/contributors/access-request")).body).toEqual({ status: "pending" });
    expect((await new Client(h.app).get("/contributors/access-request")).status).toBe(404);   // other browsers learn nothing
    anon.cookies.set("match_access_request", "00000000-0000-4000-8000-000000000000.forged");
    expect((await anon.get("/contributors/access-request")).status).toBe(404);

    const student = await newStudent(h, "norole@itb.ac.id");
    expect((await student.get("/admin/contributor-requests")).status).toBe(403);
    const pending = (await admin.get("/admin/contributor-requests")).body.requests;
    expect(pending).toHaveLength(1);
    expect((await admin.post(`/admin/contributor-requests/${pending[0].id}/approve`)).body).toEqual({ status: "approved" });
    expect((await admin.post(`/admin/contributor-requests/${pending[0].id}/approve`)).status).toBe(409);

    const mail = lastMail(h, "contrib@hmif.itb.ac.id");
    const token = tokenFrom(mail.text);
    const c = new Client(h.app);
    expect((await c.post("/auth/sign-in", { email: "contrib@hmif.itb.ac.id", password: "anything-at-all" })).status).toBe(401);   // no password yet
    expect((await c.post("/auth/activate-contributor", { token, password: "contributor-pass-1" })).body).toEqual({ status: "activated" });
    expect((await c.post("/auth/activate-contributor", { token, password: "contributor-pass-2" })).status).toBe(410);
    expect((await c.post("/auth/sign-in", { email: "contrib@hmif.itb.ac.id", password: "contributor-pass-1" })).body).toEqual({ status: "authenticated", role: "contributor" });
    contributor = c;
  });
});

describe("opportunity entry and publishing (M8 -> M2)", () => {
  const input = (title: string, extra: Record<string, unknown> = {}) => ({
    title, type: "scholarship", organizer: "Test org", description: "Sample", deadline: deadlineIn(5), sourceUrl: null, requirements: [], documents: [], ...extra,
  });

  it("students cannot use the contributor API; invalid requirement shapes are rejected", async () => {
    const student = await newStudent(h, "plain@itb.ac.id");
    expect((await student.post("/contributor/opportunities", input("Nope"))).status).toBe(403);
    expect((await contributor.post("/contributor/opportunities", input("Bad", { requirements: [{ type: "gpa", value: { op: "~", val: 3 } }] }))).status).toBe(400);
    expect((await contributor.post("/contributor/opportunities", input("Bad2", { requirements: [{ type: "free_text", value: {}, originalText: "" }] }))).status).toBe(400);
    expect((await contributor.post("/contributor/opportunities", input("Bad3", { documents: [{ documentTypeId: 9999 }] }))).status).toBe(422);
    expect((await contributor.post("/contributor/opportunities", input("Bad4", { isTeam: true }))).status).toBe(400);
  });

  async function create(title: string, days: number, extra: Record<string, unknown> = {}) {
    const res = await contributor.post("/contributor/opportunities", input(title, { deadline: deadlineIn(days), ...extra }));
    expect(res.status).toBe(201);
    return res.body.opportunity.id as string;
  }
  const publish = (id: string) => contributor.post(`/contributor/opportunities/${id}/publish`);

  it("keeps drafts hidden, refuses publishing without an official source, then publishes with confirmation", async () => {
    const draft = await create("Merit Scholarship", 5, {
      requirements: [
        { type: "gpa", value: { op: ">=", val: 3 }, originalText: "GPA at least 3.00" },
        { type: "semester", value: { op: "between", min: 3, max: 8 }, originalText: "Semester 3-8" },
        { type: "free_text", value: {}, originalText: "Active in a student organization" },
      ],
      documents: [{ documentTypeId: docIds.transcript, isRequired: true }, { documentTypeId: docIds.studentCard, isRequired: true }, { documentTypeId: docIds.statement, isRequired: false }],
    });
    opp.merit = draft;
    const student = await newStudent(h, "viewer@itb.ac.id");
    expect((await student.get(`/opportunities/${draft}`)).status).toBe(404);
    expect((await student.get("/opportunities")).body.opportunities).toHaveLength(0);

    const refused = await publish(draft);
    expect(refused.status).toBe(422);
    expect(refused.body.error.details).toEqual({ field: "sourceUrl" });
    expect((await contributor.put(`/contributor/opportunities/${draft}`, input("Merit Scholarship", { deadline: deadlineIn(5), sourceUrl: "https://finaid.itb.ac.id/merit", requirements: [{ type: "gpa", value: { op: ">=", val: 3 }, originalText: "GPA at least 3.00" }, { type: "semester", value: { op: "between", min: 3, max: 8 }, originalText: "Semester 3-8" }, { type: "free_text", value: {}, originalText: "Active in a student organization" }], documents: [{ documentTypeId: docIds.transcript, isRequired: true }, { documentTypeId: docIds.studentCard, isRequired: true }, { documentTypeId: docIds.statement, isRequired: false }] }))).status).toBe(200);
    const published = await publish(draft);
    expect(published.status).toBe(200);
    expect(published.body.opportunity).toMatchObject({ status: "published", sourceUrl: "https://finaid.itb.ac.id/merit", needsSourceReview: false });
    expect(published.body.opportunity.lastConfirmedAt).toBe(BASE_NOW.toISOString());
    expect((await student.get("/opportunities")).body.opportunities).toHaveLength(1);
  });

  it("only the owner (or an admin) can edit; unpublishing hides it again", async () => {
    const id = await create("Owner Only", 9, { sourceUrl: "https://example.org/a" });
    // second contributor
    await h.db.query("insert into users (email, password_hash, role, email_verified_at) values ('c2@itb.ac.id', (select password_hash from users where email = 'admin@itb.ac.id'), 'contributor', now())");
    const c2 = await signInAs(h, "c2@itb.ac.id", "correct-horse-battery");
    expect((await c2.post(`/contributor/opportunities/${id}/publish`)).status).toBe(403);
    expect((await c2.get(`/contributor/opportunities/${id}`)).status).toBe(403);
    expect((await admin.post(`/contributor/opportunities/${id}/publish`)).status).toBe(200);
    expect((await contributor.post(`/contributor/opportunities/${id}/unpublish`)).body.opportunity.status).toBe("draft");
    expect((await contributor.del(`/contributor/opportunities/${id}`)).status).toBe(204);
  });

  it("database also enforces: a published row needs a source link", async () => {
    await expect(h.db.query("update opportunities set source_url = null where id = $1", [opp.merit])).rejects.toThrow(/published_has_source/);
  });

  it("creates the remaining fixtures", async () => {
    opp.challenge = await create("Innovation Challenge", 7, {
      type: "competition", sourceUrl: "https://example.org/challenge", isTeam: true, teamMin: 3, teamMax: 4,
      requirements: [{ type: "gpa", value: { op: ">=", val: 3.4 }, originalText: "GPA 3.40" }, { type: "team_size", value: { op: "between", min: 3, max: 4 }, originalText: "3-4 members" }],
      documents: [{ documentTypeId: docIds.studentCard }, { documentTypeId: docIds.proposal }],
    });
    opp.grant = await create("Simple Grant", 23, {
      sourceUrl: "https://example.org/grant", requirements: [{ type: "gpa", value: { op: ">=", val: 3 }, originalText: "GPA 3.00" }],
      documents: [{ documentTypeId: docIds.transcript }, { documentTypeId: docIds.studentCard }],
    });
    opp.research = await create("Research Award", 18, { sourceUrl: "https://example.org/research", requirements: [{ type: "gpa", value: { op: ">=", val: 3.5 }, originalText: "GPA 3.50" }], documents: [{ documentTypeId: docIds.transcript }] });
    opp.closed = await create("Old Program", -4, { sourceUrl: "https://example.org/old", documents: [{ documentTypeId: docIds.transcript }] });
    opp.results = await create("Recipients", -12, { sourceUrl: "https://example.org/recipients", listingType: "results" });
    for (const id of [opp.challenge, opp.grant, opp.research, opp.closed, opp.results]) expect((await publish(id!)).status).toBe(200);
  });
});

describe("student planning flow (M1, M2, M3, M4, M5, M6)", () => {
  let s: Client;
  let other: Client;
  const saved: Record<string, string> = {};

  it("profile: empty fields are null, GPA is stored as a range, ''/null mean 'prefer not to say'", async () => {
    s = await newStudent(h, "flow@itb.ac.id");
    other = await newStudent(h, "other@itb.ac.id");
    expect((await s.get("/me/profile")).body.profile).toMatchObject({ fullName: null, semester: null, gpaMin: null, gpaMax: null, incomeBracket: null, enrollment: null, clashWindowDays: 3 });
    const put = await s.put("/me/profile", { fullName: "Flow Tester", studyProgram: "Informatics", faculty: "STEI", entryYear: 2024, semester: 5, gpaRange: "3.25-3.49", incomeRange: "" });
    expect(put.body.profile).toMatchObject({ gpaRange: "3.25-3.49", gpaMin: 3.25, gpaMax: 3.49, incomeBracket: null, faculty: "STEI" });
    expect((await s.put("/me/profile", { fullName: "x", studyProgram: "y", faculty: "z", entryYear: 1990, semester: 5, gpaRange: "" })).status).toBe(400);
    expect((await s.put("/me/profile", { fullName: "x", studyProgram: "y", faculty: "z", entryYear: 2024, semester: 5, gpaRange: "9.99-10" })).status).toBe(400);
    expect((await s.get("/me/profile")).body.profile.fullName).toBe("Flow Tester");
  });

  it("lists published items with lifecycle and filters", async () => {
    const all = (await s.get("/opportunities")).body.opportunities as any[];
    expect(all.map((o) => o.title)).toEqual(["Old Program", "Recipients", "Merit Scholarship", "Innovation Challenge", "Research Award", "Simple Grant"].sort((a, b) => all.findIndex((o) => o.title === a) - all.findIndex((o) => o.title === b)));
    expect(all.find((o) => o.title === "Old Program").lifecycle).toBe("closed");
    expect(all.find((o) => o.title === "Recipients").lifecycle).toBe("results");
    expect((await s.get("/opportunities?lifecycle=open")).body.opportunities).toHaveLength(4);
    expect((await s.get("/opportunities?type=competition")).body.opportunities).toHaveLength(1);
    expect((await s.get("/opportunities?q=grant")).body.opportunities).toHaveLength(1);
  });

  it("eligibility: per-requirement met / not met / unknown, read-only", async () => {
    const merit = (await s.get(`/opportunities/${opp.merit}/eligibility`)).body;
    expect(merit.overall).toBe("unknown");
    expect(merit.results.map((r: any) => r.status)).toEqual(["met", "met", "unknown"]);
    expect(merit.results[2]).toMatchObject({ originalText: "Active in a student organization", type: "free_text" });
    expect((await s.get(`/opportunities/${opp.research}/eligibility`)).body.overall).toBe("not_eligible");
    expect((await s.get(`/opportunities/${opp.grant}/eligibility`)).body.overall).toBe("eligible");
    expect((await s.get(`/opportunities/${opp.challenge}/eligibility`)).body.results.map((r: any) => r.status)).toEqual(["unknown", "unknown"]);
  });

  it("board: save is idempotent, only open applications can be saved", async () => {
    const first = await s.post("/me/saved", { opportunityId: opp.merit });
    expect(first.status).toBe(201);
    saved.merit = first.body.saved.id;
    const again = await s.post("/me/saved", { opportunityId: opp.merit });
    expect(again.status).toBe(200);
    expect(again.body.saved.id).toBe(saved.merit);
    expect((await s.post("/me/saved", { opportunityId: opp.closed })).status).toBe(422);
    expect((await s.post("/me/saved", { opportunityId: opp.results })).status).toBe(422);
    expect((await s.post("/me/saved", { opportunityId: "00000000-0000-4000-8000-000000000000" })).status).toBe(404);
    saved.challenge = (await s.post("/me/saved", { opportunityId: opp.challenge })).body.saved.id;
    saved.grant = (await s.post("/me/saved", { opportunityId: opp.grant })).body.saved.id;
    expect((await s.get("/me/saved")).body.items).toHaveLength(3);
  });

  it("users cannot touch each other's board items", async () => {
    expect((await other.patch(`/me/saved/${saved.merit}`, { note: "hijack" })).status).toBe(404);
    expect((await other.get(`/me/saved/${saved.merit}/checklist`)).status).toBe(404);
    await other.del(`/me/saved/${saved.merit}`);
    expect((await s.get("/me/saved")).body.items).toHaveLength(3);
    expect((await other.get("/me/saved")).body.items).toHaveLength(0);
  });

  it("clash warning names both items and suggests the one with more checklist left", async () => {
    const { clashes } = (await s.get("/me/clashes")).body;
    expect(clashes).toHaveLength(1);    // merit (+5d) and challenge (+7d) are 2 days apart; grant (+23d) is far away
    expect(clashes[0]).toMatchObject({ a: opp.merit, b: opp.challenge, gapDays: 2 });
    expect(clashes[0].suggestFirst).toBe(opp.merit);   // merit: 2 required docs left; challenge: 2 left -> tie goes to the earlier deadline
    expect((await s.get("/me/saved")).body.clashes).toHaveLength(1);
  });

  it("checklist: one ready document ticks every checklist that needs it; progress counts required docs only", async () => {
    expect((await s.get(`/me/saved/${saved.merit}/checklist`)).body).toMatchObject({ done: 0, total: 2 });
    expect((await s.put(`/me/documents/${docIds.studentCard}`, { isReady: true })).body).toEqual({ updated: true });
    expect((await s.put(`/me/documents/${docIds.studentCard}`, { isReady: true })).body).toEqual({ updated: true });   // idempotent
    expect((await s.put("/me/documents/9999", { isReady: true })).status).toBe(404);
    const merit = (await s.get(`/me/saved/${saved.merit}/checklist`)).body;
    const grant = (await s.get(`/opportunities/${opp.grant}/checklist`)).body;
    expect(merit).toMatchObject({ done: 1, total: 2, percent: 50 });
    expect(grant).toMatchObject({ done: 1, total: 2 });
    expect(merit.items.find((i: any) => i.slug === "statement")).toMatchObject({ isRequired: false, isReady: false });
    expect((await other.get(`/opportunities/${opp.grant}/checklist`)).body.done).toBe(0);   // flags are per student
    // the clash view shrinks as documents become ready
    expect((await s.get("/me/clashes")).body.clashes[0].first.remainingDocuments).toBe(1);
  });

  it("readiness: 'ready to submit' needs eligibility + all required documents", async () => {
    let r = (await s.get(`/opportunities/${opp.grant}/readiness`)).body;
    expect(r).toMatchObject({ ready: false, percent: 66, lifecycle: "open" });   // 1 requirement met + 1 of 2 documents = 2 of 3 -> 66%
    await s.put(`/me/documents/${docIds.transcript}`, { isReady: true });
    r = (await s.get(`/opportunities/${opp.grant}/readiness`)).body;
    expect(r).toMatchObject({ ready: true, percent: 100 });
    const merit = (await s.get(`/opportunities/${opp.merit}/readiness`)).body;
    expect(merit.ready).toBe(false);    // free-text requirement stays unknown
  });

  it("team size lives on the saved item and only for team competitions", async () => {
    expect((await s.patch(`/me/saved/${saved.merit}`, { teamSize: 3 })).status).toBe(422);
    expect((await s.patch(`/me/saved/${saved.challenge}`, { teamSize: 3 })).body.saved.teamSize).toBe(3);
    expect((await s.get(`/opportunities/${opp.challenge}/eligibility`)).body.results[1]).toMatchObject({ status: "met", type: "team_size" });
    expect((await s.patch(`/me/saved/${saved.challenge}`, { teamSize: 9 })).body.saved.teamSize).toBe(9);
    expect((await s.get(`/opportunities/${opp.challenge}/eligibility`)).body.results[1].status).toBe("not_met");
    expect((await s.patch(`/me/saved/${saved.challenge}`, { teamSize: 99 })).status).toBe(400);
  });

  it("submitted items leave the clash calculation (contract #6)", async () => {
    expect((await s.patch(`/me/saved/${saved.challenge}`, { status: "submitted" })).body.saved.status).toBe("submitted");
    expect((await s.get("/me/clashes")).body.clashes).toHaveLength(0);
    await s.patch(`/me/saved/${saved.challenge}`, { status: "saved" });
    expect((await s.get("/me/clashes")).body.clashes).toHaveLength(1);
  });

  it("clash window is adjustable per student", async () => {
    await s.put("/me/profile", { fullName: "Flow Tester", studyProgram: "Informatics", faculty: "STEI", entryYear: 2024, semester: 5, gpaRange: "3.25-3.49", clashWindowDays: 1 });
    expect((await s.get("/me/clashes")).body.clashes).toHaveLength(0);
    await s.put("/me/profile", { fullName: "Flow Tester", studyProgram: "Informatics", faculty: "STEI", entryYear: 2024, semester: 5, gpaRange: "3.25-3.49", clashWindowDays: 3 });
  });

  it("notes and reminder preferences persist", async () => {
    await s.put("/me/notes", { notes: "call finaid on Monday" });
    await s.put("/me/reminders", { sevenDays: true, threeDays: true, oneDay: false });
    expect((await s.get("/me/settings")).body).toMatchObject({ notes: "call finaid on Monday", reminders: { sevenDays: true, threeDays: true, oneDay: false } });
    await s.put("/me/reminders", { sevenDays: true, threeDays: true, oneDay: true });
  });

  it("endpoints refuse anonymous callers and the wrong role", async () => {
    const anon = new Client(h.app);
    for (const url of ["/opportunities", "/me/profile", "/me/saved", "/me/clashes", "/me/notifications", "/document-types"]) expect((await anon.get(url)).status).toBe(401);
    expect((await contributor.get("/me/saved")).status).toBe(403);
  });
});

describe("daily reminders (M7)", () => {
  it("sends 3-day reminders once, creates in-app notices, and is idempotent", async () => {
    const s = await signInAs(h, "flow@itb.ac.id", "student-password-1");
    // merit deadline is +5 days; move the clock so it is 3 days away (merit: not ready) and challenge is 5 days away.
    clock.current = new Date(BASE_NOW.getTime() + 2 * 86_400_000);
    const before = h.mailer.outbox.length;
    const run = await runDailyReminders(ctx());
    expect(run.sent).toHaveLength(1);
    expect(run.sent[0]!.daysBefore).toBe(3);
    const mail = h.mailer.outbox.slice(before);
    expect(mail).toHaveLength(1);
    expect(mail[0]).toMatchObject({ to: "flow@itb.ac.id", subject: "Merit Scholarship is due in 3 days" });
    expect(mail[0]!.text).toContain("marked unknown");          // all documents are ready; only the free-text requirement is left to check
    expect(mail[0]!.text).not.toContain("Documents you still need");
    expect((await runDailyReminders(ctx())).sent).toHaveLength(0);      // second run the same day: nothing new
    expect(h.mailer.outbox.length).toBe(before + 1);
    const notes = (await s.get("/me/notifications")).body;
    expect(notes.unread).toBe(1);
    expect(notes.notifications[0].title).toBe("Merit Scholarship is due in 3 days");
    expect((await s.post(`/me/notifications/${notes.notifications[0].id}/read`)).status).toBe(204);
    expect((await s.get("/me/notifications")).body.unread).toBe(0);
  });

  // Sessions expire after 7 days of *test clock*, so each step signs in again after moving the clock.
  const at = async (days: number): Promise<Client> => { clock.current = new Date(BASE_NOW.getTime() + days * 86_400_000); return signInAs(h, "flow@itb.ac.id", "student-password-1"); };

  it("skips ready items, not-eligible items, submitted items and disabled reminder days", async () => {
    let s = await at(2);
    await s.post("/me/saved", { opportunityId: opp.research });
    s = await at(20);   // grant due in 3 days but ready (both documents ticked); research already closed
    expect((await runDailyReminders(ctx())).sent).toHaveLength(0);
    await at(15);       // research due in 3 days but the student is not eligible (GPA range below 3.50)
    expect((await runDailyReminders(ctx())).sent).toHaveLength(0);
    s = await at(22);   // grant due in 1 day; make it "not ready" again, with the 1-day reminder switched off
    await s.put("/me/reminders", { sevenDays: true, threeDays: true, oneDay: false });
    await s.put(`/me/documents/${docIds.studentCard}`, { isReady: false });
    expect((await runDailyReminders(ctx())).sent).toHaveLength(0);
    await s.put("/me/reminders", { sevenDays: true, threeDays: true, oneDay: true });
    const before = h.mailer.outbox.length;
    const run = await runDailyReminders(ctx());
    expect(run.sent).toHaveLength(1);
    expect(run.sent[0]!.daysBefore).toBe(1);
    expect(h.mailer.outbox[before]).toMatchObject({ subject: "Simple Grant is due tomorrow" });
    expect(h.mailer.outbox[before]!.text).toContain("Student ID card");   // the missing document is named
    expect(h.mailer.outbox[before]!.text).not.toContain("Academic transcript");
    // submitted items are not reminded
    const grantSaved = (await s.get("/me/saved")).body.items.find((i: any) => i.opportunityId === opp.grant);
    await s.patch(`/me/saved/${grantSaved.id}`, { status: "submitted" });
    await h.db.query("delete from reminder_log");
    expect((await runDailyReminders(ctx())).sent).toHaveLength(0);
  });

  it("a failed e-mail releases the claim so the reminder is retried, without duplicate notices", async () => {
    const s = await at(22);
    const grantSaved = (await s.get("/me/saved")).body.items.find((i: any) => i.opportunityId === opp.grant);
    await s.patch(`/me/saved/${grantSaved.id}`, { status: "saved" });
    await h.db.query("delete from reminder_log; delete from notifications");
    h.mailer.failNext.value = true;
    const failed = await runDailyReminders(ctx());
    expect(failed).toMatchObject({ failed: 1 });
    expect(failed.sent).toHaveLength(0);
    expect((await h.db.query("select count(*)::int as n from notifications")).rows[0]!.n).toBe(0);
    const retry = await runDailyReminders(ctx());
    expect(retry.sent).toHaveLength(1);
    expect((await h.db.query("select count(*)::int as n from notifications")).rows[0]!.n).toBe(1);
  });

  it("the HTTP trigger requires the cron secret", async () => {
    const anon = new Client(h.app, null);
    expect((await anon.get("/internal/jobs/daily-reminders")).status).toBe(401);
    expect((await anon.call("GET", "/internal/jobs/daily-reminders", undefined, { authorization: "Bearer wrong" })).status).toBe(401);
    const ok = await anon.call("GET", "/internal/jobs/daily-reminders", undefined, { authorization: "Bearer cron-secret" });
    expect(ok.status).toBe(200);
    expect(ok.body).toHaveProperty("sent");
    clock.current = BASE_NOW;
  });
});

describe("account deletion (privacy)", () => {
  it("removes the account and all of its data", async () => {
    clock.current = BASE_NOW;
    const s = await signInAs(h, "flow@itb.ac.id", "student-password-1");
    const id = (await s.get("/auth/session")).body.userId;
    expect((await s.del("/me")).status).toBe(204);
    expect((await s.get("/auth/session")).status).toBe(401);
    for (const table of ["profiles", "saved_applications", "student_documents", "notifications", "sessions"]) {
      expect((await h.db.query(`select count(*)::int as n from ${table} where user_id = $1`, [id])).rows[0]!.n).toBe(0);
    }
    expect((await new Client(h.app).post("/auth/sign-in", { email: "flow@itb.ac.id", password: "student-password-1" })).status).toBe(401);
  });
});

describe("optional AI helper", () => {
  it("is disabled (503) without a key", async () => {
    expect((await contributor.post("/contributor/suggest-fields", { announcementText: "Beasiswa untuk mahasiswa ITB dengan IPK minimal 3.00." })).status).toBe(503);
  });
  it("returns a validated draft and drops malformed requirements when enabled", async () => {
    const fake: typeof fetch = async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({
      title: "Beasiswa X", type: "scholarship", requirements: [{ type: "gpa", value: { op: ">=", val: 3 }, originalText: "IPK 3.00" }, { type: "gpa", value: { op: "approximately", val: "high" }, originalText: "bad" }],
    }) }] } }] }), { status: 200 });
    const h2 = await createHarness({ geminiApiKey: "k" }, fake);
    try {
      await h2.db.query("insert into users (email, password_hash, role, email_verified_at) values ('c@itb.ac.id', (select password_hash from users where email='admin@itb.ac.id'), 'contributor', now())");
      const c = await signInAs(h2, "c@itb.ac.id", "correct-horse-battery");
      const res = await c.post("/contributor/suggest-fields", { announcementText: "Beasiswa untuk mahasiswa ITB dengan IPK minimal 3.00." });
      expect(res.status).toBe(200);
      expect(res.body.draft.requirements).toHaveLength(1);
      expect(res.body.rejectedRequirements).toHaveLength(1);
      expect(res.body.draft).not.toHaveProperty("sourceUrl");   // the draft never carries a publish decision
    } finally { await h2.close(); }
  });
});
