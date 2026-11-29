import type { Metadata } from "next";
import type { ReactElement } from "react";
import { ContributorPendingCard } from "@/features/auth/components/ContributorPendingCard";

export const metadata: Metadata = { title: "Contributor access status" };

export default function ContributorPendingPage(): ReactElement {
  return <ContributorPendingCard />;
}
