import type { Metadata } from "next";
import type { ReactElement } from "react";
import { TeamView } from "@/features/student/components/PlanningViews";

export const metadata: Metadata = { title: "Team planning" };

export default function TeamPage(): ReactElement { return <TeamView />; }
