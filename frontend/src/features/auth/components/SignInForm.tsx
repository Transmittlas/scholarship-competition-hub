"use client";

import Link from "next/link";
import type { FormEvent, ReactElement } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { signIn } from "../auth.service";
import type { SignInResponse } from "../auth.types";
import { readRequiredField } from "../auth.validation";
import { useSubmission } from "../hooks/useSubmission";
import { FormFeedback } from "./FormFeedback";
import styles from "./auth.module.css";

export function SignInForm(): ReactElement {
  const { state, submit } = useSubmission();

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const data: FormData = new FormData(event.currentTarget);
    await submit(async (): Promise<string> => {
      const session: SignInResponse = await signIn({ email: readRequiredField(data, "email").trim(), password: readRequiredField(data, "password") });
      return `You are signed in as a ${session.role}. Your MATCH session is ready.`;
    });
  }

  return (
    <div className={styles.cardContent}>
      <div className={styles.cardHeading}><h2>Welcome back</h2><p>Your next opportunity starts here.</p></div>
      <form className={styles.form} onSubmit={handleSubmit} aria-busy={state.status === "submitting"}>
        <Field id="email" name="email" label="Email" type="email" placeholder="Enter your email" autoComplete="username" required />
        <Field id="password" name="password" label="Password" type="password" placeholder="Enter password" autoComplete="current-password" required />
        <Link className={styles.forgotLink} href="/forgot-password">Forgot password?</Link>
        <FormFeedback state={state} />
        <div className={styles.submitButton}><Button type="submit" variant="primary" disabled={state.status === "submitting"}>{state.status === "submitting" ? "Signing in…" : "Sign in"}</Button></div>
      </form>
      <div className={styles.alternativeActions}>
        <ButtonLink href="/sign-up" variant="secondary">Create student account</ButtonLink>
      </div>
      <Link className={styles.textLink} href="/contributor/request-access">Request contributor access</Link>
      <Link className={styles.subtleLink} href="/home">Explore student preview</Link>
    </div>
  );
}
