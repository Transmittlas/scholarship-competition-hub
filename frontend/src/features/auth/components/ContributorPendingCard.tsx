"use client";

import { LockKeyhole, Mail } from "lucide-react";
import { useEffect, useState } from "react";
import type { ReactElement } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ApiConfigurationError, ApiRequestError, ApiResponseError } from "@/lib/api-client";
import { getContributorAccess } from "../auth.service";
import type { ContributorAccessResponse, SubmissionState } from "../auth.types";
import { FormFeedback } from "./FormFeedback";
import styles from "./auth.module.css";

export function ContributorPendingCard(): ReactElement {
  const [access, setAccess] = useState<ContributorAccessResponse | null>(null);
  const [refreshKey, setRefreshKey] = useState<number>(0);
  const [state, setState] = useState<SubmissionState>({ status: "submitting" });

  useEffect((): (() => void) => {
    const controller: AbortController = new AbortController();
    async function checkAccess(): Promise<void> {
      setState({ status: "submitting" });
      try {
        const result: ContributorAccessResponse = await getContributorAccess(controller.signal);
        if (!controller.signal.aborted) {
          setAccess(result);
          setState({ status: "success", message: "Your access status is up to date." });
        }
      } catch (error: unknown) {
        if (controller.signal.aborted) return;
        if (!(error instanceof ApiConfigurationError || error instanceof ApiRequestError || error instanceof ApiResponseError)) throw error;
        if (error instanceof ApiRequestError) console.error("Access status check failed", { ...error.context });
        setState({ status: "error", message: error.message });
      }
    }
    void checkAccess();
    return (): void => { controller.abort(); };
  }, [refreshKey]);

  if (access?.status === "approved") {
    return <div className={styles.cardContent}><div className={styles.cardHeading}><h2>Access approved</h2><p>Your contributor request has been approved.</p></div><StatusBadge status="met" /><p className={styles.statusDescription}>Open the activation link in your official email to create your password. Once your account is active, use the same sign-in page as students.</p><ButtonLink href="/sign-in" variant="primary">Back to sign in</ButtonLink></div>;
  }
  if (access?.status === "rejected") {
    return <div className={styles.cardContent}><div className={styles.cardHeading}><h2>Request not approved</h2><p>We could not confirm your affiliation.</p></div><p className={styles.statusDescription}>Check the details and proof of affiliation in your request before submitting again.</p><ButtonLink href="/contributor/request-access" variant="primary">Review request details</ButtonLink></div>;
  }
  return (
    <div className={styles.cardContent}>
      <div className={styles.cardHeading}><h2>{access ? "Request submitted" : "Contributor access"}</h2><p>{access ? "Thank you for helping our campus community." : "Check the status of your access request."}</p></div>
      {access ? <>
        <StatusBadge status="pending" />
        <div className={styles.notice}><LockKeyhole size={20} aria-hidden="true" /><div><h3>Publishing access is locked</h3><p>We will confirm your institutional affiliation.</p></div></div>
        <p className={styles.emailNote}><Mail size={17} aria-hidden="true" /><span>An approval link will be sent to your verified email.</span></p>
      </> : null}
      {state.status === "error" && <FormFeedback state={state} />}
      <Button type="button" variant="secondary" disabled={state.status === "submitting"} onClick={(): void => { setRefreshKey((value: number): number => value + 1); }}>{state.status === "submitting" ? "Checking status…" : "Check status again"}</Button>
      <ButtonLink href="/sign-in" variant="secondary">Back to sign in</ButtonLink>
    </div>
  );
}
