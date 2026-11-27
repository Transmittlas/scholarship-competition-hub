"use client";

import { Mail } from "lucide-react";
import type { FormEvent, ReactElement } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { requestPasswordReset } from "../auth.service";
import { readRequiredField } from "../auth.validation";
import { useSubmission } from "../hooks/useSubmission";
import { FormFeedback } from "./FormFeedback";
import styles from "./auth.module.css";

export function ForgotPasswordForm(): ReactElement {
  const { state, submit } = useSubmission();

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const data: FormData = new FormData(event.currentTarget);
    await submit(async (): Promise<string> => {
      await requestPasswordReset({ email: readRequiredField(data, "email").trim() });
      return "If an account is registered with this email, we will send a password reset link. Please check your inbox and spam folder.";
    });
  }

  return (
    <div className={styles.cardContent}>
      <div className={styles.cardHeading}><h2>{state.status === "success" ? "Check your email" : "Forgot password?"}</h2><p>Reset the password for your student or contributor account.</p></div>
      {state.status === "success" ? <>
        <span className={styles.messageIcon}><Mail size={26} aria-hidden="true" /></span>
        <FormFeedback state={state} />
      </> : <form className={styles.form} onSubmit={handleSubmit} aria-busy={state.status === "submitting"}>
        <Field id="email" name="email" label="Email" type="email" placeholder="Enter your account email" autoComplete="email" required />
        <FormFeedback state={state} />
        <div className={styles.submitButton}><Button type="submit" variant="primary" disabled={state.status === "submitting"}>{state.status === "submitting" ? "Sending link…" : "Send reset link"}</Button></div>
      </form>}
      <ButtonLink href="/sign-in" variant="secondary">Back to sign in</ButtonLink>
    </div>
  );
}
