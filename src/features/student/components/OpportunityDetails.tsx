"use client";

import Link from "next/link";
import type { FormEvent, ReactElement } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { SelectField } from "@/components/ui/Field";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { documentLabels, getTodayDate, gpaOptions } from "../student.data";
import { formatDate, getOpportunityStatus, getSampleEligibility } from "../student.logic";
import type { EligibilityResult, Opportunity, OpportunityStatus, RequirementResult } from "../student.types";
import { useStudentPreview } from "../StudentPreviewProvider";
import { EligibilityBadge } from "./EligibilityBadge";
import { SaveOpportunityButton } from "./SaveOpportunityButton";
import { SourceInformation } from "./SourceInformation";
import styles from "../student.module.css";

export function OpportunityDetails({ id }: Readonly<{ id: string }>): ReactElement {
  const { state, opportunities, saveProfile } = useStudentPreview();
  const opportunity: Opportunity | undefined = opportunities.find((item: Opportunity): boolean => item.id === id);
  if (opportunity === undefined) throw new RangeError(`Unknown opportunity: ${id}`);
  const eligibility: EligibilityResult = getSampleEligibility(opportunity, state.profile);
  const status: OpportunityStatus = getOpportunityStatus(opportunity, getTodayDate());

  function handleGpaUpdate(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const value: FormDataEntryValue | null = new FormData(event.currentTarget).get("gpaRange");
    const option = gpaOptions.find((item): boolean => item.value === value && item.value !== "");
    if (option === undefined) throw new TypeError("Select a GPA range before updating your profile.");
    saveProfile({ ...state.profile, gpaRange: option.value });
  }

  return <>
    <div className={styles.pageHeading}><div><p className={styles.eyebrow}>{opportunity.category} · {status === "results" ? "Results announcement" : "Sample application"}</p><h1>{opportunity.title}</h1><p>{opportunity.organizer} · {status === "results" ? "Announced" : "Deadline"} {formatDate(opportunity.deadline)}</p></div><Link href="/opportunities" className={styles.textLink}>Back to Discover</Link></div>
    <div className={styles.eligibilityLayout}>
      <aside className={`${styles.surface} ${styles.opportunitySummary}`}><div className={styles.summaryPoster}><img src={opportunity.poster} alt="Illustrative opportunity poster" /></div><h2>{opportunity.title}</h2><span className={`${styles.badge} ${status === "open" ? styles.open : status === "results" ? styles.deadlineBadge : styles.closed}`}>{status === "open" ? "Open" : status === "closed" ? "Closed" : "Results"}</span><p className={styles.muted}>{opportunity.description}</p>{status === "open" && <SaveOpportunityButton opportunity={opportunity} variant="primary" />}<SourceInformation opportunity={opportunity} /></aside>
      <div className={styles.detailContent}>
        {status !== "results" ? <section id="eligibility" className={styles.surface} aria-labelledby="eligibility-heading"><div className={styles.sectionHeading}><h2 id="eligibility-heading">Eligibility matching</h2><EligibilityBadge status={eligibility.status} /></div><div className={styles.tableScroll} tabIndex={0} role="region" aria-label="Eligibility requirement comparison"><table className={styles.comparisonTable}><thead><tr><th scope="col">Requirement</th><th scope="col">Your profile</th><th scope="col">Status</th><th scope="col">Reason</th></tr></thead><tbody>{eligibility.requirements.map((item: RequirementResult): ReactElement => <tr key={item.label}><th scope="row">{item.label}</th><td>{item.profileValue}</td><td><StatusBadge status={item.status} /></td><td>{item.explanation}</td></tr>)}</tbody></table></div><p className={styles.helper}>Profile values are self-reported. “Met” means they match a sample rule; it does not mean MATCH or an institution has verified them. The same requirements are evaluated in every state.</p>
          {state.profile.gpaRange === "" && <form className={styles.inlineProfileForm} onSubmit={handleGpaUpdate}><SelectField id="inline-gpa" name="gpaRange" label="Add your missing GPA range" required defaultValue=""><option value="" disabled>Select a GPA range</option>{gpaOptions.filter((item): boolean => item.value !== "").map((item): ReactElement => <option value={item.value} key={item.value}>{item.label}</option>)}</SelectField><Button type="submit" variant="secondary">Update GPA range</Button></form>}
          {eligibility.status !== "eligible" && <Link href="/profile" className={styles.textLink}>Update my profile</Link>}
        </section> : <section className={styles.surface}><h2>Recipient announcement</h2><p className={styles.muted}>This is a sample results announcement, not an open application. It cannot be saved as an active application or marked ready to submit.</p></section>}
        {status !== "results" && <section className={styles.surface} aria-labelledby="required-documents-heading"><h2 id="required-documents-heading">Required documents</h2><p className={styles.muted}>You can review this list before saving the opportunity.</p><ul className={styles.documentList}>{opportunity.documents.map((documentId: string): ReactElement => <li key={documentId}>{documentLabels[documentId]}</li>)}</ul>{opportunity.teamRequirement !== null && <p className={styles.muted}>Team requirement: {opportunity.teamRequirement.minimum}–{opportunity.teamRequirement.maximum} members, including you.</p>}<div className={styles.formActions}><ButtonLink href={`/opportunities/${id}/checklist`} variant="secondary">Open checklist</ButtonLink><ButtonLink href={`/opportunities/${id}/readiness`} variant="secondary">View readiness</ButtonLink></div></section>}
      </div>
    </div>
  </>;
}
