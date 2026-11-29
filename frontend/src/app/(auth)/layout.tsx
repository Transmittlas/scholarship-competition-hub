import type { ReactElement, ReactNode } from "react";
import { AuthShell } from "@/features/auth/components/AuthShell";

export default function AuthLayout({ children }: Readonly<{ children: ReactNode }>): ReactElement {
  return <AuthShell>{children}</AuthShell>;
}
