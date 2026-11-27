"use client";

import { useRef, useState } from "react";
import { ApiConfigurationError, ApiRequestError, ApiResponseError } from "@/lib/api-client";
import { FormValidationError } from "../auth.validation";
import type { SubmissionState } from "../auth.types";

type SubmissionController = Readonly<{
  state: SubmissionState;
  submit: (operation: () => Promise<string>) => Promise<void>;
}>;

export function useSubmission(): SubmissionController {
  const [state, setState] = useState<SubmissionState>({ status: "idle" });
  const submitting = useRef<boolean>(false);

  async function submit(operation: () => Promise<string>): Promise<void> {
    if (submitting.current) return;
    submitting.current = true;
    setState({ status: "submitting" });
    try {
      const message: string = await operation();
      setState({ status: "success", message });
    } catch (error: unknown) {
      if (!(error instanceof ApiConfigurationError || error instanceof ApiRequestError || error instanceof ApiResponseError || error instanceof FormValidationError)) throw error;
      if (error instanceof ApiRequestError) console.error("Account request failed", { ...error.context });
      setState({ status: "error", message: error.message });
    } finally {
      submitting.current = false;
    }
  }

  return { state, submit };
}
