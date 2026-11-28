"use client";

import { CalendarDays } from "lucide-react";
import type { ReactElement } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { formatDate, getOpportunityStatus, getSampleEligibility } from "../student.logic";
import { getTodayDate } from "../student.data";
import type { EligibilityResult, Opportunity, OpportunityStatus } from "../student.types";
import { useStudentPreview } from "../StudentPreviewProvider";
import { EligibilityBadge } from "./EligibilityBadge";
import { SaveOpportunityButton } from "./SaveOpportunityButton";
import { SourceReviewWarning } from "./SourceInformation";
import styles from "../student.module.css";

export function OpportunityCard({ opportunity }: Readonly<{ opportunity: Opportunity }>): ReactElement {
  const { state } = useStudentPreview();
  const eligibility: EligibilityResult = getSampleEligibility(opportunity, state.profile);
  const status: OpportunityStatus = getOpportunityStatus(opportunity, getTodayDate());
  return <article className={styles.opportunityCard}>
    <div className={styles.posterFrame}><img src={opportunity.poster} alt={`Illustrative ${opportunity.category} poster; sample opportunity`} /><span className={styles.posterLabel}>{opportunity.category}</span></div>
    <div className={styles.opportunityBody}>
      <div className={styles.badgeRow}><span className={`${styles.badge} ${status === "open" ? styles.open : status === "results" ? styles.deadlineBadge : styles.closed}`}>{status === "open" ? "Open" : status === "closed" ? "Closed" : "Results"}</span>{status !== "results" && <EligibilityBadge status={eligibility.status} />}</div>
      <h3>{opportunity.title}</h3>
      <p className={styles.organizer}>{opportunity.organizer}</p>
      <p className={styles.dateLine}><CalendarDays size={16} aria-hidden="true" />{status === "results" ? "Announcement" : "Deadline"}: {formatDate(opportunity.deadline)}</p>
      <SourceReviewWarning opportunity={opportunity} />
      {status === "open" ? <div className={styles.cardActions}><ButtonLink href={`/opportunities/${opportunity.id}`} variant="primary">View details</ButtonLink><SaveOpportunityButton opportunity={opportunity} variant="secondary" /></div> : <div className={styles.singleCardAction}><ButtonLink href={`/opportunities/${opportunity.id}`} variant="secondary">{status === "results" ? "View announcement" : "View details"}</ButtonLink>{status === "results" && <p className={styles.helper}>Not an open application</p>}</div>}
    </div>
  </article>;
}
