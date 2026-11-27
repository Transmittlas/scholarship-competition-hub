export type AccountRole = "student" | "contributor";
export type SignInInput = Readonly<{ email: string; password: string }>;
export type SignInResponse = Readonly<{ status: "authenticated"; role: AccountRole }>;
export type RegistrationInput = Readonly<{ email: string; password: string }>;
export type EmailInput = Readonly<{ email: string }>;
export type EmailVerificationInput = Readonly<{ token: string }>;
export type PasswordLinkInput = Readonly<{ token: string; password: string }>;
export type AuthLinkState =
  | Readonly<{ status: "loading" }>
  | Readonly<{ status: "missing" }>
  | Readonly<{ status: "ready"; token: string }>;
export type ContributorRequestInput = Readonly<{
  organization: string;
  email: string;
  affiliation: string;
  proofUrl: string;
}>;
export type ContributorAccessStatus = "pending" | "approved" | "rejected";
export type ContributorAccessResponse = Readonly<{ status: ContributorAccessStatus }>;
export type SubmissionState =
  | Readonly<{ status: "idle" }>
  | Readonly<{ status: "submitting" }>
  | Readonly<{ status: "success"; message: string }>
  | Readonly<{ status: "error"; message: string }>;
