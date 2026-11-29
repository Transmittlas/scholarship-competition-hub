import type { Metadata } from "next";
import type { ReactElement } from "react";
import { AccountSettings } from "@/features/student/components/AccountSettings";

export const metadata: Metadata = { title: "Account settings" };

export default function SettingsPage(): ReactElement {
  return <AccountSettings />;
}
