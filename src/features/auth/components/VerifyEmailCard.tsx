"use client";

import { Mail } from "lucide-react";
import type { FormEvent, ReactElement } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { verifyStudentEmail } from "../auth.service";
import { FormValidationError } from "../auth.validation";
import { useAuthLinkToken } from "../hooks/useAuthLinkToken";
import { useSubmission } from "../hooks/useSubmission";
import { FormFeedback } from "./FormFeedback";
import { ResendVerificationForm } from "./ResendVerificationForm";
import styles from "./auth.module.css";

export function VerifyEmailCard(): ReactElement {
  const link = useAuthLinkToken();
  const { state, submit } = useSubmission();

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    await submit(async (): Promise<string> => {
      if (link.status !== "ready") throw new FormValidationError("Open the verification link from your ITB inbox to verify your email.");
      await verifyStudentEmail({ token: link.token });
      return "Your ITB email is verified. Sign in to continue and complete your student profile.";
    });
  }

  return (
    <div className={styles.cardContent}>
      <div className={styles.cardHeading}><h2>{state.status === "success" ? "Email verified" : "Verify your ITB email"}</h2><p>One more step to get your student account ready.</p></div>
      <span className={styles.messageIcon}><Mail size={26} aria-hidden="true" /></span>
      {link.status === "loading" && <p className={styles.statusDescription} role="status">Reading your verification link…</p>}
      {link.status === "missing" && <p className={styles.statusDescription}>After creating your account, open the verification link in your ITB inbox. Check your spam folder if you cannot find it.</p>}
      {link.status === "ready" && state.status !== "success" && <form className={styles.form} onSubmit={handleSubmit} aria-busy={state.status === "submitting"}>
        <p className={styles.statusDescription}>Confirm your email to continue setting up your student account.</p>
        <FormFeedback state={state} />
        <Button type="submit" variant="primary" disabled={state.status === "submitting"}>{state.status === "submitting" ? "Verifying email…" : "Verify email"}</Button>
      </form>}
      {state.status === "success" ? <FormFeedback state={state} /> : link.status !== "loading" && <ResendVerificationForm />}
      <ButtonLink href="/sign-in" variant="secondary">Back to sign in</ButtonLink>
    </div>
  );
}
