import type { Metadata } from "next";
import type { ReactElement } from "react";
import { ReadyToSubmit } from "@/features/student/components/PlanningViews";

export const metadata: Metadata = { title: "Ready to submit" };

export default function ReadyBoardPage(): ReactElement { return <ReadyToSubmit />; }
