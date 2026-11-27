"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { FormEvent, ReactElement } from "react";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { registerStudent } from "../auth.service";
import { readRequiredField, validateNewPassword, validateStudentEmail } from "../auth.validation";
import { useSubmission } from "../hooks/useSubmission";
import { FormFeedback } from "./FormFeedback";
import styles from "./auth.module.css";

export function StudentRegistrationForm(): ReactElement {
  const router = useRouter();
  const { state, submit } = useSubmission();

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const data: FormData = new FormData(event.currentTarget);
    await submit(async (): Promise<string> => {
      await registerStudent({
        email: validateStudentEmail(readRequiredField(data, "email")),
        password: validateNewPassword(readRequiredField(data, "password"), readRequiredField(data, "confirmation")),
      });
      router.push("/verify-email");
      return "Check your ITB inbox for a verification email before signing in.";
    });
  }

  return (
    <div className={styles.cardContent}>
      <div className={styles.cardHeading}><h2>Create your account</h2><p>One profile. More possibilities.</p></div>
      <div className={styles.accountType}>
        <span className={styles.fieldLabel} id="account-type-label">Account type</span>
        <nav className={styles.accountChoices} aria-labelledby="account-type-label">
          <Link href="/sign-up" aria-current="page" className={styles.selectedChoice}>Student</Link>
          <Link href="/contributor/request-access">Contributor</Link>
        </nav>
      </div>
      <form className={styles.form} onSubmit={handleSubmit} aria-busy={state.status === "submitting"}>
        <Field id="email" name="email" label="ITB email" type="email" placeholder="Enter your ITB email" autoComplete="username" required />
        <Field id="password" name="password" label="Password" type="password" placeholder="Create password" autoComplete="new-password" minLength={8} hint="Use at least 8 characters." required />
        <Field id="confirmation" name="confirmation" label="Confirm password" type="password" placeholder="Repeat password" autoComplete="new-password" minLength={8} required />
        <FormFeedback state={state} />
        <div className={styles.submitButton}><Button type="submit" variant="primary" disabled={state.status === "submitting"}>{state.status === "submitting" ? "Creating account…" : "Create account"}</Button></div>
      </form>
      <p className={styles.footerText}>Already registered? <Link href="/sign-in" className={styles.inlineLink}>Sign in</Link></p>
    </div>
  );
}
