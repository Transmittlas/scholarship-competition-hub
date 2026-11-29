import type { ReactElement, ReactNode } from "react";
import { StudentPreviewProvider } from "@/features/student/StudentPreviewProvider";
import { StudentShell } from "@/features/student/components/StudentShell";

export default function StudentLayout({ children }: Readonly<{ children: ReactNode }>): ReactElement {
  return <StudentPreviewProvider><StudentShell>{children}</StudentShell></StudentPreviewProvider>;
}
