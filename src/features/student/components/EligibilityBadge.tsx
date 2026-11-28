import { Check, HelpCircle, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactElement } from "react";
import type { EligibilityStatus } from "../student.types";
import styles from "../student.module.css";

type EligibilityAppearance = Readonly<{ label: string; icon: LucideIcon; className: string }>;
const appearances: Readonly<Record<EligibilityStatus, EligibilityAppearance>> = {
  eligible: { label: "Eligible", icon: Check, className: "eligible" },
  "not-eligible": { label: "Not eligible", icon: X, className: "notEligible" },
  "needs-review": { label: "Needs review", icon: HelpCircle, className: "needsReview" },
};

export function EligibilityBadge({ status }: Readonly<{ status: EligibilityStatus }>): ReactElement {
  const appearance: EligibilityAppearance = appearances[status];
  const Icon: LucideIcon = appearance.icon;
  return <span className={`${styles.badge} ${styles[appearance.className]}`}><Icon size={14} aria-hidden="true" />{appearance.label}</span>;
}
