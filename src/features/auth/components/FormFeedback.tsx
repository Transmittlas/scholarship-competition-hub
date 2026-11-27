import { CircleAlert, CircleCheck } from "lucide-react";
import type { ReactElement } from "react";
import type { SubmissionState } from "../auth.types";
import styles from "./auth.module.css";

export function FormFeedback({ state }: Readonly<{ state: SubmissionState }>): ReactElement | null {
  if (state.status === "idle" || state.status === "submitting") return null;
  const isError: boolean = state.status === "error";
  const Icon = isError ? CircleAlert : CircleCheck;
  return (
    <div className={`${styles.feedback} ${isError ? styles.feedbackError : styles.feedbackSuccess}`} role={isError ? "alert" : "status"}>
      <Icon size={18} aria-hidden="true" /><p>{state.message}</p>
    </div>
  );
}
