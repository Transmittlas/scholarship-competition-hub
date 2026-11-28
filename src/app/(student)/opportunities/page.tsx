import type { Metadata } from "next";
import type { ReactElement } from "react";
import { DiscoverOpportunities } from "@/features/student/components/DiscoverOpportunities";

export const metadata: Metadata = { title: "Discover opportunities" };

export default function OpportunitiesPage(): ReactElement { return <DiscoverOpportunities />; }
