"use client";

import Link from "next/link";
import type { ReactElement } from "react";
import { ButtonLink } from "@/components/ui/Button";
import type { Opportunity } from "../student.types";
import { useStudentPreview } from "../StudentPreviewProvider";
import { DocumentChecklist } from "./DocumentChecklist";
import { SaveOpportunityButton } from "./SaveOpportunityButton";
import { TeamRequirementForm } from "./TeamRequirementForm";
import { isOpenOpportunity } from "../student.logic";
import { getTodayDate } from "../student.data";
import styles from "../student.module.css";

export function OpportunityChecklist({ id }: Readonly<{ id: string }>): ReactElement {
  const { state, opportunities } = useStudentPreview();
  const opportunity: Opportunity | undefined = opportunities.find((item: Opportunity): boolean => item.id === id);
  if (opportunity === undefined) throw new RangeError(`Unknown opportunity: ${id}`);
  return <><div className={styles.pageHeading}><div><p className={styles.eyebrow}>{opportunity.title}</p><h1>Document checklist</h1><p>One checklist, with prepared documents reused across your applications.</p></div><Link href="/board" className={styles.textLink}>Back to Personal Board</Link></div><div className={styles.detailContent}><section className={styles.surface}><div className={styles.sectionHeading}><h2>{opportunity.title}</h2><span className={styles.autosaveBadge}>Autosaved locally</span></div><DocumentChecklist opportunity={opportunity} /><div className={styles.formActions}><ButtonLink href={`/opportunities/${id}/readiness`} variant="primary">View readiness</ButtonLink><ButtonLink href={`/opportunities/${id}#eligibility`} variant="secondary">Check eligibility</ButtonLink>{!state.savedIds.includes(id) && isOpenOpportunity(opportunity, getTodayDate()) && <SaveOpportunityButton opportunity={opportunity} variant="secondary" />}</div></section><TeamRequirementForm opportunity={opportunity} /></div></>;
}
