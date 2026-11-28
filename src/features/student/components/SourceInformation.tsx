import { TriangleAlert } from "lucide-react";
import type { ReactElement } from "react";
import { getTodayDate } from "../student.data";
import { formatDate, needsSourceReview } from "../student.logic";
import type { Opportunity } from "../student.types";
import styles from "../student.module.css";

export function SourceReviewWarning({ opportunity }: Readonly<{ opportunity: Opportunity }>): ReactElement | null {
  if (!needsSourceReview(opportunity, getTodayDate())) return null;
  return <div className={styles.sourceWarning}><TriangleAlert size={16} aria-hidden="true" /><span>Confirmation needs review{opportunity.lastConfirmedAt !== null && <small>Sample confirmation: {formatDate(opportunity.lastConfirmedAt)}</small>}</span></div>;
}

export function SourceInformation({ opportunity }: Readonly<{ opportunity: Opportunity }>): ReactElement {
  return <div className={styles.sourceInformation}><strong>Source information</strong><p>Illustrative MATCH listing. No contributor or official institution has verified this sample.</p>{opportunity.lastConfirmedAt !== null && <p>Confirmation date (sample): {formatDate(opportunity.lastConfirmedAt)}</p>}<SourceReviewWarning opportunity={opportunity} />{opportunity.sourceUrl !== null ? <a className={styles.textLink} href={opportunity.sourceUrl} target="_blank" rel="noreferrer">Official source</a> : <p className={styles.helper}>An official source link is not provided for this fictional opportunity.</p>}</div>;
}
