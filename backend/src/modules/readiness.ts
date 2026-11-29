import type { Queryable } from "../db/db";
import { lifecycleOf, loadEligibility } from "./opportunities";
import type { Lifecycle, OpportunityRow } from "./opportunities";
import type { EligibilityResult } from "./rule-engine";

// M5 — checklist and readiness. Progress is always computed from student_documents, never stored (contract #9).

export type ChecklistItem = Readonly<{ documentTypeId: number; slug: string; name: string; isRequired: boolean; isReady: boolean }>;
export type Checklist = Readonly<{ items: readonly ChecklistItem[]; done: number; total: number; percent: number }>;

/** Contract #9 — getChecklist(userId, opportunityId). done/total count required documents only. */
export async function loadChecklist(db: Queryable, userId: string, opportunityId: string): Promise<Checklist> {
  const found = await db.query<{ document_type_id: number; slug: string; name: string; is_required: boolean; is_ready: boolean | null }>(
    `select od.document_type_id, d.slug, d.name, od.is_required, sd.is_ready
       from opportunity_documents od join document_types d on d.id = od.document_type_id
       left join student_documents sd on sd.document_type_id = od.document_type_id and sd.user_id = $1
      where od.opportunity_id = $2 order by od.is_required desc, d.name`, [userId, opportunityId]);
  const items: readonly ChecklistItem[] = found.rows.map((r) => ({ documentTypeId: r.document_type_id, slug: r.slug, name: r.name, isRequired: r.is_required, isReady: r.is_ready === true }));
  const required: readonly ChecklistItem[] = items.filter((i: ChecklistItem): boolean => i.isRequired);
  const done: number = required.filter((i: ChecklistItem): boolean => i.isReady).length;
  return { items, done, total: required.length, percent: required.length === 0 ? 100 : Math.round(done / required.length * 100) };
}

export type Readiness = Readonly<{
  percent: number; ready: boolean; lifecycle: Lifecycle; eligibility: EligibilityResult; checklist: Checklist;
  confirmedRequirements: number; totalRequirements: number;
}>;

/** "Ready to submit" = still open, nothing is "not met"/"unknown", and every required document is ready (Final Day task 2). */
export async function computeReadiness(db: Queryable, userId: string, opportunity: OpportunityRow, today: string): Promise<Readiness> {
  const [eligibility, checklist] = await Promise.all([loadEligibility(db, userId, opportunity.id), loadChecklist(db, userId, opportunity.id)]);
  const lifecycle: Lifecycle = lifecycleOf(opportunity, today);
  const confirmed: number = eligibility.results.filter((r): boolean => r.status === "met").length;
  const total: number = eligibility.results.length + checklist.total;
  const prepared: number = confirmed + checklist.done;
  return {
    percent: total === 0 ? 100 : Math.floor(prepared / total * 100),
    ready: lifecycle === "open" && eligibility.overall === "eligible" && checklist.done === checklist.total,
    lifecycle, eligibility, checklist, confirmedRequirements: confirmed, totalRequirements: eligibility.results.length,
  };
}
