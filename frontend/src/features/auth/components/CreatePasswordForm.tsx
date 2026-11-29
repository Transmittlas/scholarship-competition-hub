"use client";

import type { FormEvent, ReactElement } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { activateContributor } from "../auth.service";
import { FormValidationError, readRequiredField, validateNewPassword } from "../auth.validation";
import { useAuthLinkToken } from "../hooks/useAuthLinkToken";
import { useSubmission } from "../hooks/useSubmission";
import { FormFeedback } from "./FormFeedback";
import { NewPasswordFields } from "./NewPasswordFields";
import styles from "./auth.module.css";

export function CreatePasswordForm(): ReactElement {
  const link = useAuthLinkToken();
  const { state, submit } = useSubmission();

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const data: FormData = new FormData(event.currentTarget);
    await submit(async (): Promise<string> => {
      if (link.status !== "ready") throw new FormValidationError("Open the activation link from your approval email to create your password.");
      await activateContributor({ token: link.token, password: validateNewPassword(readRequiredField(data, "password"), readRequiredField(data, "confirmation")) });
      return "Your contributor account is active. You can now sign in with your approved email and new password.";
    });
  }

  return (
    <div className={styles.cardContent}>
      <div className={styles.cardHeading}><h2>Create your password</h2><p>Activate your approved contributor account.</p></div>
      {link.status === "loading" && <p className={styles.statusDescription} role="status">Reading your activation link…</p>}
      {link.status === "missing" && <>
        <FormFeedback state={{ status: "error", message: "An activation link is required. Open the latest approval email from MATCH to create your password." }} />
        <ButtonLink href="/contributor/pending" variant="secondary">Check access status</ButtonLink>
      </>}
      {link.status === "ready" && state.status !== "success" && <form className={styles.form} onSubmit={handleSubmit} aria-busy={state.status === "submitting"}>
        <NewPasswordFields />
        <FormFeedback state={state} />
        <div className={styles.submitButton}><Button type="submit" variant="primary" disabled={state.status === "submitting"}>{state.status === "submitting" ? "Activating account…" : "Activate account"}</Button></div>
      </form>}
      {state.status === "success" && <FormFeedback state={state} />}
      <ButtonLink href="/sign-in" variant="secondary">Back to sign in</ButtonLink>
    </div>
  );
}
