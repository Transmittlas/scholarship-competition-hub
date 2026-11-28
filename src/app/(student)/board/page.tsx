import type { Metadata } from "next";
import type { ReactElement } from "react";
import { PersonalBoard } from "@/features/student/components/PersonalBoard";

export const metadata: Metadata = { title: "My board" };

export default function BoardPage(): ReactElement { return <PersonalBoard />; }
