import type { Metadata } from "next";
import type { ReactElement } from "react";
import { NotesView } from "@/features/student/components/PlanningViews";

export const metadata: Metadata = { title: "My notes" };

export default function NotesPage(): ReactElement { return <NotesView />; }
