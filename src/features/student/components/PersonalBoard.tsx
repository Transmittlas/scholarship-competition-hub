"use client";

import { Bookmark, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { ChangeEvent, ReactElement } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { SelectField } from "@/components/ui/Field";
import { getTodayDate } from "../student.data";
import { findDeadlineClashes, formatDate, getSampleEligibility, isOpenOpportunity } from "../student.logic";
import type { DeadlineClash, Opportunity } from "../student.types";
import { useStudentPreview } from "../StudentPreviewProvider";
import { ChecklistProgress } from "./DocumentChecklist";
import { EligibilityBadge } from "./EligibilityBadge";
import { RemoveOpportunityButton } from "./RemoveOpportunityButton";
import styles from "../student.module.css";

export function BoardList({ opportunities }: Readonly<{ opportunities: readonly Opportunity[] }>): ReactElement {
  const { state } = useStudentPreview();
  return <div className={styles.boardList}>{opportunities.map((item: Opportunity): ReactElement => <article className={styles.boardRow} key={item.id}>
    <div><h2>{item.title}</h2><p className={styles.organizer}>{item.organizer}</p><p className={styles.dateLine}>{formatDate(item.deadline)}</p><span className={`${styles.badge} ${isOpenOpportunity(item, getTodayDate()) ? styles.open : styles.closed}`}>{isOpenOpportunity(item, getTodayDate()) ? "Open" : "Closed"}</span></div>
    <div><span className={styles.boardLabel}>Eligibility</span><EligibilityBadge status={getSampleEligibility(item, state.profile).status} /></div>
    <div><ChecklistProgress opportunity={item} readyDocumentIds={state.readyDocumentIds} /></div>
    <div className={styles.boardActions}>{isOpenOpportunity(item, getTodayDate()) ? <><ButtonLink href={`/opportunities/${item.id}/checklist`} variant="primary">Open checklist</ButtonLink><Link className={styles.textLink} href={`/opportunities/${item.id}/readiness`}>View readiness</Link></> : <ButtonLink href={`/opportunities/${item.id}`} variant="secondary">View details</ButtonLink>}<RemoveOpportunityButton opportunity={item} /></div>
  </article>)}</div>;
}

export function PersonalBoard(): ReactElement {
  const { state, opportunities } = useStudentPreview();
  const [group, setGroup] = useState<"active" | "closed">("active");
  const [category, setCategory] = useState<string>("all");
  const today: string = getTodayDate();
  const saved: readonly Opportunity[] = opportunities.filter((item: Opportunity): boolean => state.savedIds.includes(item.id));
  const active: readonly Opportunity[] = saved.filter((item: Opportunity): boolean => isOpenOpportunity(item, today));
  const closed: readonly Opportunity[] = saved.filter((item: Opportunity): boolean => !isOpenOpportunity(item, today));
  const visible: readonly Opportunity[] = (group === "active" ? active : closed).filter((item: Opportunity): boolean => category === "all" || item.category === category);
  const clashes: readonly DeadlineClash[] = findDeadlineClashes(active, state.readyDocumentIds, today, 3);
  return <>
    <div className={styles.pageHeading}><div><p className={styles.eyebrow}>Make room for what comes next</p><h1>Personal board</h1><p>Keep active applications in focus. Past applications stay in their own section.</p></div><Link href="/board/ready" className={styles.textLink}>Ready to submit</Link></div>
    <div className={styles.boardToolbar}><div className={styles.filterRow} role="group" aria-label="Saved application status"><button type="button" aria-pressed={group === "active"} onClick={(): void => { setGroup("active"); }}>Active ({active.length})</button><button type="button" aria-pressed={group === "closed"} onClick={(): void => { setGroup("closed"); }}>Closed / past ({closed.length})</button></div><SelectField id="board-category" label="Category" value={category} onChange={(event: ChangeEvent<HTMLSelectElement>): void => { setCategory(event.currentTarget.value); }}><option value="all">All saved categories</option><option value="scholarship">Scholarships</option><option value="competition">Competitions</option></SelectField></div>
    {group === "active" && clashes.map((clash: DeadlineClash): ReactElement => <div className={styles.clashNotice} key={`${clash.first.id}-${clash.second.id}`}><TriangleAlert size={21} aria-hidden="true" /><div><strong>Deadline clash: {clash.daysApart} {clash.daysApart === 1 ? "day" : "days"} apart</strong><p>{clash.first.title} ({formatDate(clash.first.deadline)}) and {clash.second.title} ({formatDate(clash.second.deadline)}).</p><p>Start with <Link href={`/opportunities/${clash.startWith.id}/checklist`}>{clash.startWith.title}</Link>: it has more documents left to prepare, or the earlier deadline when counts tie.</p></div></div>)}
    {visible.length > 0 ? <BoardList opportunities={visible} /> : <div className={styles.emptyState}><Bookmark size={32} aria-hidden="true" /><h2>{group === "active" ? "No active opportunities here" : "No past opportunities here"}</h2><p>Try another category or save an open opportunity from Discover.</p><ButtonLink href="/opportunities" variant="primary">Discover opportunities</ButtonLink></div>}
  </>;
}
