"use client";

import type { FormEvent, ReactElement } from "react";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { resendVerificationEmail } from "../auth.service";
import { readRequiredField, validateStudentEmail } from "../auth.validation";
import { useSubmission } from "../hooks/useSubmission";
import { FormFeedback } from "./FormFeedback";
import styles from "./auth.module.css";

export function ResendVerificationForm(): ReactElement {
  const { state, submit } = useSubmission();

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const data: FormData = new FormData(event.currentTarget);
    await submit(async (): Promise<string> => {
      await resendVerificationEmail({ email: validateStudentEmail(readRequiredField(data, "email")) });
      return "If this account is waiting for verification, we will send a new link. Please check your inbox and spam folder.";
    });
  }

  return (
    <div className={styles.resendSection}>
      <h3>Need a new verification link?</h3>
      <form className={styles.form} onSubmit={handleSubmit} aria-busy={state.status === "submitting"}>
        <Field id="verification-email" name="email" label="ITB email" type="email" placeholder="Enter your ITB email" autoComplete="email" required />
        <FormFeedback state={state} />
        <Button type="submit" variant="secondary" disabled={state.status === "submitting"}>{state.status === "submitting" ? "Sending link…" : "Resend verification email"}</Button>
      </form>
    </div>
  );
}
