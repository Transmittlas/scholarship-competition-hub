import type { Metadata } from "next";
import type { ReactElement } from "react";
import { ContributorRequestForm } from "@/features/auth/components/ContributorRequestForm";

export const metadata: Metadata = { title: "Request contributor access" };

export default function ContributorRequestPage(): ReactElement {
  return <ContributorRequestForm />;
}
