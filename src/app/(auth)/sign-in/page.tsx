import type { Metadata } from "next";
import type { ReactElement } from "react";
import { SignInForm } from "@/features/auth/components/SignInForm";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage(): ReactElement {
  return <SignInForm />;
}
