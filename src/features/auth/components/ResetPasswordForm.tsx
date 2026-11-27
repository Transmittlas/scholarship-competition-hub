"use client";

import type { FormEvent, ReactElement } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { resetPassword } from "../auth.service";
import { FormValidationError, readRequiredField, validateNewPassword } from "../auth.validation";
import { useAuthLinkToken } from "../hooks/useAuthLinkToken";
import { useSubmission } from "../hooks/useSubmission";
import { FormFeedback } from "./FormFeedback";
import { NewPasswordFields } from "./NewPasswordFields";
import styles from "./auth.module.css";

export function ResetPasswordForm(): ReactElement {
  const link = useAuthLinkToken();
  const { state, submit } = useSubmission();

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const data: FormData = new FormData(event.currentTarget);
    await submit(async (): Promise<string> => {
      if (link.status !== "ready") throw new FormValidationError("Open the reset link from your email before setting a new password.");
      await resetPassword({ token: link.token, password: validateNewPassword(readRequiredField(data, "password"), readRequiredField(data, "confirmation")) });
      return "Your password has been updated. Sign in with your new password.";
    });
  }

  return (
    <div className={styles.cardContent}>
      <div className={styles.cardHeading}><h2>Reset your password</h2><p>Choose a new password for your MATCH account.</p></div>
      {link.status === "loading" && <p className={styles.statusDescription} role="status">Reading your reset link…</p>}
      {link.status === "missing" && <>
        <FormFeedback state={{ status: "error", message: "A password reset link is required. Open the latest email from MATCH or request a new link." }} />
        <ButtonLink href="/forgot-password" variant="primary">Request a reset link</ButtonLink>
      </>}
      {link.status === "ready" && state.status !== "success" && <form className={styles.form} onSubmit={handleSubmit} aria-busy={state.status === "submitting"}>
        <NewPasswordFields />
        <FormFeedback state={state} />
        <div className={styles.submitButton}><Button type="submit" variant="primary" disabled={state.status === "submitting"}>{state.status === "submitting" ? "Updating password…" : "Save new password"}</Button></div>
      </form>}
      {state.status === "success" && <FormFeedback state={state} />}
      <ButtonLink href="/sign-in" variant="secondary">Back to sign in</ButtonLink>
    </div>
  );
}
