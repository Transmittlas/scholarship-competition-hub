import { notFound } from "next/navigation";
import type { ReactElement } from "react";
import { createSampleOpportunities, getTodayDate } from "@/features/student/student.data";
import type { Opportunity } from "@/features/student/student.types";
import { OpportunityDetails } from "@/features/student/components/OpportunityDetails";

export default async function OpportunityPage({ params }: Readonly<{ params: Promise<{ id: string }> }>): Promise<ReactElement> {
  const { id } = await params;
  if (!createSampleOpportunities(getTodayDate()).some((item: Opportunity): boolean => item.id === id)) notFound();
  return <OpportunityDetails id={id} />;
}
