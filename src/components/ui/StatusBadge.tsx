import { Check, Clock3, HelpCircle, TriangleAlert, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactElement } from "react";
import styles from "./ui.module.css";

export type Status = "met" | "not-met" | "unknown" | "clash" | "pending";
type StatusAppearance = Readonly<{ label: string; icon: LucideIcon }>;
const appearances: Readonly<Record<Status, StatusAppearance>> = {
  met: { label: "Met", icon: Check },
  "not-met": { label: "Not met", icon: X },
  unknown: { label: "Unknown", icon: HelpCircle },
  clash: { label: "Clash", icon: TriangleAlert },
  pending: { label: "Pending approval", icon: Clock3 },
};

export function StatusBadge({ status }: Readonly<{ status: Status }>): ReactElement {
  const { label, icon: Icon }: StatusAppearance = appearances[status];
  return <span className={`${styles.badge} ${styles[status]}`}><Icon size={14} aria-hidden="true" />{label}</span>;
}
