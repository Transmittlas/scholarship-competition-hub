"use client";

import { CheckCircle2, CircleAlert } from "lucide-react";
import Link from "next/link";
import type { ReactElement } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { getTodayDate } from "../student.data";
import { getApplicationReadiness } from "../student.logic";
import type { Opportunity, ReadinessResult } from "../student.types";
import { useStudentPreview } from "../StudentPreviewProvider";
import { TeamRequirementForm } from "./TeamRequirementForm";
import styles from "../student.module.css";

export function ApplicationReadiness({ id }: Readonly<{ id: string }>): ReactElement {
  const { state, opportunities } = useStudentPreview();
  const opportunity: Opportunity | undefined = opportunities.find((item: Opportunity): boolean => item.id === id);
  if (opportunity === undefined) throw new RangeError(`Unknown opportunity: ${id}`);
  const result: ReadinessResult = getApplicationReadiness(opportunity, state, getTodayDate());
  const StatusIcon = result.ready ? CheckCircle2 : CircleAlert;
  return <><div className={styles.pageHeading}><div><p className={styles.eyebrow}>{opportunity.title}</p><h1>Application readiness</h1><p>Preparation for {opportunity.title}, based on your saved profile and checklist.</p></div><Link href="/board" className={styles.textLink}>Back to Personal Board</Link></div><div className={styles.detailContent}><section className={styles.surface}><div className={styles.sectionHeading}><h2>{opportunity.title}</h2><span className={`${styles.badge} ${result.ready ? styles.open : styles.deadlineBadge}`}>{result.ready ? "Ready to submit" : result.status === "closed" ? "Application closed" : "Not ready"}</span></div><p className={styles.readinessPercent}>{result.percent}% prepared</p><progress className={styles.readinessProgress} value={result.percent} max={100} aria-label={`${opportunity.title}: ${result.percent}% prepared`} /><h3 className={styles.breakdownHeading}>Preparation breakdown</h3><dl className={styles.readinessBreakdown}><div><dt>Eligibility requirements</dt><dd>{result.confirmedRequirements}/{result.eligibility.requirements.length} met · <Link href={`/opportunities/${id}#eligibility`}>Check eligibility</Link></dd></div><div><dt>Required documents</dt><dd>{result.documents.ready}/{result.documents.total} prepared · <Link href={`/opportunities/${id}/checklist`}>Open checklist</Link></dd></div><div><dt>Team requirement</dt><dd>{result.team === null ? "Not applicable" : `${result.team.profileValue} · ${result.team.status === "met" ? "Met" : "Needs attention"}`}</dd></div><div><dt>Application status</dt><dd>{result.status === "open" ? "Open" : "Closed"}</dd></div></dl><div className={result.ready ? styles.successNotice : styles.warning}><StatusIcon size={19} aria-hidden="true" /> {result.ready ? "Your sample preparation is complete. Confirm the official requirements and submit through the organizer; MATCH does not submit applications." : result.status !== "open" ? "This application is closed. Even a complete checklist cannot make it ready to submit." : "Complete any missing eligibility requirements, documents, and team preparation before submitting."}</div><div className={styles.formActions}><ButtonLink href={`/opportunities/${id}/checklist`} variant="primary">Open checklist</ButtonLink>{result.eligibility.status !== "eligible" && <ButtonLink href={`/opportunities/${id}#eligibility`} variant="secondary">Check eligibility</ButtonLink>}{opportunity.sourceUrl !== null && <a href={opportunity.sourceUrl} className={styles.textLink} target="_blank" rel="noreferrer">Official source</a>}</div></section><TeamRequirementForm opportunity={opportunity} /></div></>;
}
