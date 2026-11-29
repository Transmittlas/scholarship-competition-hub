import type { Metadata } from "next";
import type { ReactElement } from "react";
import { StudentHome } from "@/features/student/components/StudentHome";

export const metadata: Metadata = { title: "Home" };

export default function HomePage(): ReactElement {
  return <StudentHome />;
}
