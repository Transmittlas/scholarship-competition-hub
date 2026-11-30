import { ApiResponseError, requestApi } from "@/lib/api-client";
import type { ContributorAccessResponse, ContributorRequestInput, EmailInput, EmailVerificationInput, PasswordLinkInput, RegistrationInput, SignInInput, SignInResponse } from "./auth.types";

/** POST /auth/sign-in sets an HttpOnly session cookie and returns { status: "authenticated", role: "student" | "contributor" }; the backend determines and authorizes the role. */
export async function signIn(input: SignInInput): Promise<SignInResponse> {
  const response: unknown = await requestApi({
    method: "POST",
    path: "/api/auth/sign-in",
    body: JSON.stringify(input),
    signal: undefined,
  });
  if (
    typeof response !== "object" ||
    response === null ||
    !("status" in response) ||
    response.status !== "authenticated" ||
    !("role" in response) ||
    (response.role !== "student" && response.role !== "contributor")
  ) {
    throw new ApiResponseError("/api/auth/sign-in", response);
  }
  return { status: "authenticated", role: response.role };
}

/** POST /auth/sign-up returns { status: "verification_required" }; account verification is handled by email. */
export async function registerStudent(input: RegistrationInput): Promise<void> {
  const response: unknown = await requestApi({
    method: "POST",
    path: "/api/auth/sign-up",
    body: JSON.stringify(input),
    signal: undefined,
  });
  if (
    typeof response !== "object" ||
    response === null ||
    !("status" in response) ||
    response.status !== "verification_required"
  ) {
    throw new ApiResponseError("/api/auth/sign-up", response);
  }
}

/** POST /contributors/access-requests returns { status: "pending" } after persisting the request. */
export async function requestContributorAccess(input: ContributorRequestInput): Promise<void> {
  const response: unknown = await requestApi({ method: "POST", path: "/contributors/access-requests", body: JSON.stringify(input), signal: undefined });
  if (typeof response !== "object" || response === null || !("status" in response) || response.status !== "pending") {
    throw new ApiResponseError("/contributors/access-requests", response);
  }
}

/** GET /contributors/access-request returns the verified caller's current approval status. */
export async function getContributorAccess(signal: AbortSignal): Promise<ContributorAccessResponse> {
  const response: unknown = await requestApi({ method: "GET", path: "/contributors/access-request", body: undefined, signal });
  if (typeof response !== "object" || response === null || !("status" in response)
    || (response.status !== "pending" && response.status !== "approved" && response.status !== "rejected")) {
    throw new ApiResponseError("/contributors/access-request", response);
  }
  return { status: response.status };
}

/** POST /auth/verify-email consumes a student verification token and returns { status: "verified" }. Email links use /verify-email#token=<opaque-token>. */
export async function verifyStudentEmail(input: EmailVerificationInput): Promise<void> {
  const response: unknown = await requestApi({ method: "POST", path: "/auth/verify-email", body: JSON.stringify(input), signal: undefined });
  if (typeof response !== "object" || response === null || !("status" in response) || response.status !== "verified") {
    throw new ApiResponseError("/auth/verify-email", response);
  }
}

/** POST /auth/resend-verification returns { status: "accepted" } without revealing whether an account exists. */
export async function resendVerificationEmail(input: EmailInput): Promise<void> {
  const response: unknown = await requestApi({ method: "POST", path: "/auth/resend-verification", body: JSON.stringify(input), signal: undefined });
  if (typeof response !== "object" || response === null || !("status" in response) || response.status !== "accepted") {
    throw new ApiResponseError("/auth/resend-verification", response);
  }
}

/** POST /auth/forgot-password returns { status: "accepted" }; the backend emails /reset-password#token=<opaque-token> when applicable. */
export async function requestPasswordReset(input: EmailInput): Promise<void> {
  const response: unknown = await requestApi({ method: "POST", path: "/auth/forgot-password", body: JSON.stringify(input), signal: undefined });
  if (typeof response !== "object" || response === null || !("status" in response) || response.status !== "accepted") {
    throw new ApiResponseError("/auth/forgot-password", response);
  }
}

/** POST /auth/activate-contributor consumes an approved invitation and returns { status: "activated" }. Approval emails use /create-password#token=<opaque-token>; creating a password cannot grant approval. */
export async function activateContributor(input: PasswordLinkInput): Promise<void> {
  const response: unknown = await requestApi({ method: "POST", path: "/auth/activate-contributor", body: JSON.stringify(input), signal: undefined });
  if (typeof response !== "object" || response === null || !("status" in response) || response.status !== "activated") {
    throw new ApiResponseError("/auth/activate-contributor", response);
  }
}

/** POST /auth/reset-password consumes a recovery token and returns { status: "password_updated" }; the backend validates expiration and single use. */
export async function resetPassword(input: PasswordLinkInput): Promise<void> {
  const response: unknown = await requestApi({ method: "POST", path: "/auth/reset-password", body: JSON.stringify(input), signal: undefined });
  if (typeof response !== "object" || response === null || !("status" in response) || response.status !== "password_updated") {
    throw new ApiResponseError("/auth/reset-password", response);
  }
}
