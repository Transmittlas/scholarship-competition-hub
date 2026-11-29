import type { Metadata } from "next";
import type { ReactElement } from "react";
import { StudentRegistrationForm } from "@/features/auth/components/StudentRegistrationForm";

export const metadata: Metadata = { title: "Create your account" };

export default function SignUpPage(): ReactElement {
  return <StudentRegistrationForm />;
}
