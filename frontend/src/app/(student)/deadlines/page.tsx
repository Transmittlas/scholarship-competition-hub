import type { Metadata } from "next";
import type { ReactElement } from "react";
import { DeadlineList } from "@/features/student/components/PlanningViews";

export const metadata: Metadata = { title: "Deadlines" };

export default function DeadlinesPage(): ReactElement { return <DeadlineList />; }
