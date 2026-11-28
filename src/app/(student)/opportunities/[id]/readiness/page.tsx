import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";
import { ApplicationReadiness } from "@/features/student/components/ApplicationReadiness";
import { createSampleOpportunities, getTodayDate } from "@/features/student/student.data";
import type { Opportunity } from "@/features/student/student.types";

export const metadata: Metadata = { title: "Application readiness" };

export default async function ReadinessPage({ params }: Readonly<{ params: Promise<{ id: string }> }>): Promise<ReactElement> {
  const { id } = await params;
  if (!createSampleOpportunities(getTodayDate()).some((item: Opportunity): boolean => item.id === id && item.listingType === "application")) notFound();
  return <ApplicationReadiness id={id} />;
}
