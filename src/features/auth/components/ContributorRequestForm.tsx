"use client";

import { useRouter } from "next/navigation";
import type { FormEvent, ReactElement } from "react";
import { Button } from "@/components/ui/Button";
import { Field, SelectField } from "@/components/ui/Field";
import { requestContributorAccess } from "../auth.service";
import { readRequiredField, validateProofUrl } from "../auth.validation";
import { useSubmission } from "../hooks/useSubmission";
import { AccountTypeSelector } from "./AccountTypeSelector";
import { FormFeedback } from "./FormFeedback";
import styles from "./auth.module.css";

export function ContributorRequestForm(): ReactElement {
  const router = useRouter();
  const { state, submit } = useSubmission();

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const data: FormData = new FormData(event.currentTarget);
    await submit(async (): Promise<string> => {
      await requestContributorAccess({
        organization: readRequiredField(data, "organization").trim(),
        email: readRequiredField(data, "email").trim(),
        affiliation: readRequiredField(data, "affiliation"),
        proofUrl: validateProofUrl(readRequiredField(data, "proofUrl")),
      });
      router.push("/contributor/pending");
      return "Your contributor access request has been submitted.";
    });
  }

  return (
    <div className={styles.cardContent}>
      <div className={styles.cardHeading}><h2>Request contributor access</h2><p>Share trusted opportunities with ITB students.</p></div>
      <AccountTypeSelector currentRole="contributor" />
      <form className={styles.form} onSubmit={handleSubmit} aria-busy={state.status === "submitting"}>
        <Field id="organization" name="organization" label="Organization" type="text" placeholder="Enter institution or organization" autoComplete="organization" maxLength={160} required />
        <Field id="email" name="email" label="Official email" type="email" placeholder="Enter official email" autoComplete="email" required />
        <SelectField id="affiliation" name="affiliation" label="Role / affiliation" required defaultValue="">
          <option value="" disabled>Select role</option>
          <option value="student-organization">Student organization</option>
          <option value="study-program-staff">Study program staff</option>
          <option value="scholarship-provider">Scholarship provider</option>
          <option value="competition-organizer">Competition organizer</option>
          <option value="volunteer">Volunteer</option>
        </SelectField>
        <Field id="proofUrl" name="proofUrl" label="Proof of affiliation URL" type="url" placeholder="https://" autoComplete="url" required />
        <FormFeedback state={state} />
        <div className={styles.submitButton}><Button type="submit" variant="primary" disabled={state.status === "submitting"}>{state.status === "submitting" ? "Submitting request…" : "Submit request"}</Button></div>
      </form>
      <p className={styles.footerText}>Access approval is required. Once approved, you will receive an email to activate your account.</p>
    </div>
  );
}
