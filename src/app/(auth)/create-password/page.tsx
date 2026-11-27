import type { Metadata } from "next";
import type { ReactElement } from "react";
import { CreatePasswordForm } from "@/features/auth/components/CreatePasswordForm";

export const metadata: Metadata = { title: "Activate your contributor account", referrer: "no-referrer", robots: { index: false, follow: false } };

export default function CreatePasswordPage(): ReactElement {
  return <CreatePasswordForm />;
}
