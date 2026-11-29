"use client";

import { CalendarDays, CheckCircle2, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { FormEvent, ReactElement } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { getTodayDate } from "../student.data";
import { getDaysUntil, isOpenOpportunity, isReadyToSubmit } from "../student.logic";
import type { Opportunity } from "../student.types";
import { useStudentPreview } from "../StudentPreviewProvider";
import { ChecklistProgress } from "./DocumentChecklist";
import { BoardList } from "./PersonalBoard";
import { OpportunityCard } from "./OpportunityCard";
import styles from "../student.module.css";

export function ReadyToSubmit(): ReactElement {
  const { state, opportunities } = useStudentPreview();
  const ready: readonly Opportunity[] = opportunities.filter((item: Opportunity): boolean => state.savedIds.includes(item.id) && isOpenOpportunity(item, getTodayDate()) && isReadyToSubmit(item, state, getTodayDate()));
  return <><div className={styles.pageHeading}><div><p className={styles.eyebrow}>Your preparation is paying off</p><h1>Ready to submit</h1><p>Saved, open opportunities where your profile meets every requirement and all documents and any team requirements are ready. Submit applications through the official organizer.</p></div><Link href="/board" className={styles.textLink}>Back to My Board</Link></div>{ready.length > 0 ? <BoardList opportunities={ready} /> : <div className={styles.emptyState}><CheckCircle2 size={32} aria-hidden="true" /><h2>A few more boxes to tick</h2><p>Meet the eligibility requirements and finish a saved opportunity's document checklist to see it here.</p><ButtonLink href="/board" variant="primary">Open my board</ButtonLink></div>}</>;
}

export function DeadlineList(): ReactElement {
  const { state, opportunities } = useStudentPreview();
  const today: string = getTodayDate();
  const upcoming: readonly Opportunity[] = opportunities.filter((item: Opportunity): boolean => state.savedIds.includes(item.id) && isOpenOpportunity(item, today)).toSorted((a: Opportunity, b: Opportunity): number => a.deadline.localeCompare(b.deadline));
  return <><div className={styles.pageHeading}><div><p className={styles.eyebrow}>One thing at a time</p><h1>Upcoming deadlines</h1><p>The next steps for your saved opportunities, in deadline order.</p></div></div>{upcoming.length > 0 ? <div className={styles.deadlineList}>{upcoming.map((item: Opportunity): ReactElement => <article className={`${styles.surface} ${styles.deadlineItem}`} key={item.id}><div className={styles.calendarTile}><span>{new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" }).format(new Date(`${item.deadline}T00:00:00Z`))}</span><strong>{item.deadline.slice(8)}</strong></div><div className={styles.deadlineItemBody}><span className={`${styles.badge} ${styles.deadlineBadge}`}>{getDaysUntil(item.deadline, today)} days left</span><h2>{item.title}</h2><ChecklistProgress opportunity={item} readyDocumentIds={state.readyDocumentIds} /></div><ButtonLink href={`/opportunities/${item.id}/checklist`} variant="secondary">Open checklist</ButtonLink></article>)}</div> : <div className={styles.emptyState}><h2>No deadlines coming up</h2><p>Save an open opportunity to add its deadline here.</p><ButtonLink href="/opportunities" variant="primary">Discover opportunities</ButtonLink></div>}</>;
}

export function NotesView(): ReactElement {
  const { state, saveNotes } = useStudentPreview();
  const [saved, setSaved] = useState<boolean>(false);
  function handleSave(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const value: FormDataEntryValue | null = new FormData(event.currentTarget).get("notes");
    if (typeof value !== "string") throw new TypeError("The notes field must contain text.");
    saveNotes(value);
    setSaved(true);
  }
  return <><div className={styles.pageHeading}><div><h1>My notes</h1><p>A small space for application ideas and things to remember.</p></div></div><section className={styles.surface}><form className={styles.profileForm} onSubmit={handleSave}><label className={styles.textareaLabel} htmlFor="notes">Application notes</label><textarea id="notes" name="notes" className={styles.textarea} defaultValue={state.notes} maxLength={10000} placeholder="An idea, a question for an organizer, a document to prepare…" onChange={(): void => { setSaved(false); }} />{saved && <p className={styles.successNotice} role="status">Notes saved in this browser.</p>}<div className={styles.formActions}><Button type="submit" variant="primary">Save notes</Button></div></form></section></>;
}

export function TeamView(): ReactElement {
  const { state, opportunities } = useStudentPreview();
  const competitions: readonly Opportunity[] = opportunities.filter((item: Opportunity): boolean => item.category === "competition" && state.savedIds.includes(item.id) && isOpenOpportunity(item, getTodayDate()));
  return <><div className={styles.pageHeading}><div><p className={styles.eyebrow}>Good things happen together</p><h1>Team planning</h1><p>Your saved competitions, ready for a conversation with potential teammates.</p></div><Link href="/notes" className={styles.textLink}>Open my notes</Link></div><div className={styles.surface}><div className={styles.settingsHeading}><span className={styles.metricIcon}><Users size={22} aria-hidden="true" /></span><div><h2>Plan before you team up</h2><p>Keep teammate ideas and questions in My Notes. This preview does not create teams or contact other students.</p></div></div></div><div className={styles.discoveryGrid}>{competitions.map((item: Opportunity): ReactElement => <OpportunityCard key={item.id} opportunity={item} />)}</div>{competitions.length === 0 && <div className={styles.emptyState}><h2>No saved competitions yet</h2><ButtonLink href="/opportunities" variant="primary">Discover competitions</ButtonLink></div>}</>;
}
