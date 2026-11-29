import type { Metadata } from "next";
import type { ReactElement } from "react";
import { StudentProfileForm } from "@/features/student/components/StudentProfileForm";

export const metadata: Metadata = { title: "My profile" };

export default function ProfilePage(): ReactElement {
  return <StudentProfileForm />;
}
