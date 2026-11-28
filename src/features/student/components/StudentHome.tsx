"use client";

import { Bookmark, CalendarDays, CircleCheck, Clock3 } from "lucide-react";
import Link from "next/link";
import type { ReactElement } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { getTodayDate } from "../student.data";
import { formatDate, getDaysUntil, getSampleEligibility, isOpenOpportunity, isReadyToSubmit } from "../student.logic";
import type { Opportunity } from "../student.types";
import { useStudentPreview } from "../StudentPreviewProvider";
import { ChecklistProgress } from "./DocumentChecklist";
import { OpportunityCard } from "./OpportunityCard";
import styles from "../student.module.css";

function getGreeting(): string {
  const hour: number = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Bangkok", hour: "2-digit", hourCycle: "h23" }).format(new Date()));
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

export function StudentHome(): ReactElement {
  const { state, opportunities } = useStudentPreview();
  const today: string = getTodayDate();
  const saved: readonly Opportunity[] = opportunities.filter((item: Opportunity): boolean => state.savedIds.includes(item.id));
  const upcoming: readonly Opportunity[] = saved.filter((item: Opportunity): boolean => isOpenOpportunity(item, today)).toSorted((a: Opportunity, b: Opportunity): number => a.deadline.localeCompare(b.deadline));
  const readyCount: number = upcoming.filter((item: Opportunity): boolean => isReadyToSubmit(item, state, today)).length;
  const nearCount: number = upcoming.filter((item: Opportunity): boolean => getDaysUntil(item.deadline, today) <= 14).length;
  const recommended: readonly Opportunity[] = opportunities.filter((item: Opportunity): boolean => isOpenOpportunity(item, today) && getSampleEligibility(item, state.profile).status !== "not-eligible").toSorted((a: Opportunity, b: Opportunity): number => a.deadline.localeCompare(b.deadline)).slice(0, 2);
  const next: Opportunity | undefined = upcoming[0];
  return <>
    <div className={styles.pageHeading}><div><p className={styles.eyebrow}>Your campus, your possibilities</p><h1>{getGreeting()}, {state.profile.fullName}</h1><p>A little preparation today. More possibilities tomorrow.</p></div></div>
    <div className={styles.metrics}>
      <Link href="/board" className={styles.metric}><span className={styles.metricIcon}><Bookmark size={20} aria-hidden="true" /></span><span>Saved opportunities<strong>{saved.length}</strong></span><span className={styles.metricNote}>Your personal shortlist</span></Link>
      <Link href="/deadlines" className={styles.metric}><span className={styles.metricIcon}><CalendarDays size={20} aria-hidden="true" /></span><span>Upcoming deadlines<strong>{nearCount}</strong></span><span className={styles.metricNote}>In the next 14 days</span></Link>
      <Link href="/board/ready" className={styles.metric}><span className={styles.metricIcon}><CircleCheck size={20} aria-hidden="true" /></span><span>Ready to submit<strong>{readyCount}</strong></span><span className={styles.metricNote}>Eligible &amp; documents ready</span></Link>
    </div>
    <div className={styles.homeColumns}>
      <section aria-labelledby="recommended-heading"><div className={styles.sectionHeading}><div><h2 id="recommended-heading">Recommended opportunities</h2><p>Open applications, checked against your profile.</p></div><Link href="/opportunities" className={styles.textLink}>View all</Link></div>
        {recommended.length > 0 ? <div className={styles.opportunityGrid}>{recommended.map((item: Opportunity): ReactElement => <OpportunityCard key={item.id} opportunity={item} />)}</div> : <div className={styles.emptyState}><h3>No matching opportunities yet</h3><p>Update your profile or explore all open opportunities.</p><ButtonLink href="/profile" variant="secondary">Update my profile</ButtonLink></div>}
      </section>
      <aside className={styles.deadlinePanel} aria-labelledby="next-deadline-heading"><div className={styles.sectionHeading}><h2 id="next-deadline-heading">Next deadline</h2><CalendarDays size={20} aria-hidden="true" /></div>
        {next ? <><span className={`${styles.badge} ${styles.deadlineBadge}`}><Clock3 size={14} aria-hidden="true" />{getDaysUntil(next.deadline, today)} days left</span><h3>{next.title}</h3><p className={styles.deadlineDate}>{formatDate(next.deadline)}</p><p className={styles.muted}>A few small steps now make the deadline easier.</p><ChecklistProgress opportunity={next} readyDocumentIds={state.readyDocumentIds} /><ButtonLink href={`/opportunities/${next.id}/checklist`} variant="primary">Open checklist</ButtonLink><Link href="/deadlines" className={styles.textLink}>View all deadlines</Link></> : <><p className={styles.muted}>No upcoming deadlines on your board. Save an opportunity to get started.</p><ButtonLink href="/opportunities" variant="secondary">Discover opportunities</ButtonLink></>}
      </aside>
    </div>
    <div className={styles.profileNudge}><span className={styles.metricIcon}><CircleCheck size={20} aria-hidden="true" /></span><div><strong>Better matches start with your profile</strong><p>Keep your semester and GPA range up to date. Sensitive fields stay optional.</p></div><Link href="/profile" className={styles.textLink}>Edit profile</Link></div>
  </>;
}
