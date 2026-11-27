import type { Metadata } from "next";
import type { ReactElement } from "react";
import { ResetPasswordForm } from "@/features/auth/components/ResetPasswordForm";

export const metadata: Metadata = { title: "Reset password", referrer: "no-referrer", robots: { index: false, follow: false } };

export default function ResetPasswordPage(): ReactElement {
  return <ResetPasswordForm />;
}
