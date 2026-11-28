"use client";

import type { FormEvent, ReactElement } from "react";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { getTeamRequirement } from "../student.logic";
import type { Opportunity, RequirementResult } from "../student.types";
import { useStudentPreview } from "../StudentPreviewProvider";
import styles from "../student.module.css";

export function TeamRequirementForm({ opportunity }: Readonly<{ opportunity: Opportunity }>): ReactElement | null {
  const { state, saveTeamSize } = useStudentPreview();
  const result: RequirementResult | null = getTeamRequirement(opportunity, state.teamSizes);
  if (result === null) return null;
  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const value: FormDataEntryValue | null = new FormData(event.currentTarget).get("teamSize");
    if (typeof value !== "string" || value.trim() === "") throw new TypeError("Enter the number of confirmed team members, including yourself.");
    saveTeamSize(opportunity.id, Number(value));
  }
  return <section className={styles.surface}><div className={styles.sectionHeading}><h2>Team requirement</h2><StatusBadge status={result.status} /></div><p className={styles.muted}>{result.label}. {result.explanation}</p><form onSubmit={handleSubmit} className={styles.inlineProfileForm}><Field id={`team-size-${opportunity.id}`} name="teamSize" label="Confirmed members, including you" type="number" min={0} max={50} step={1} required defaultValue={state.teamSizes[opportunity.id] ?? 0} hint="Use 0 if your team has not been formed." /><Button type="submit" variant="secondary">Update team size</Button></form><p className={styles.helper}>Saved team size: {result.profileValue}. This records preparation only; it does not create a team or contact anyone.</p></section>;
}
