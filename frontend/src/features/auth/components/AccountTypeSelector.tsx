import Link from "next/link";
import type { ReactElement } from "react";
import type { AccountRole } from "../auth.types";
import styles from "./auth.module.css";

type AccountTypeOption = Readonly<{ role: AccountRole; label: string; href: string }>;

const accountTypes: readonly AccountTypeOption[] = [
  { role: "student", label: "Student", href: "/sign-up" },
  { role: "contributor", label: "Contributor", href: "/contributor/request-access" },
];

export function AccountTypeSelector({ currentRole }: Readonly<{ currentRole: AccountRole }>): ReactElement {
  return (
    <div className={styles.accountType}>
      <span className={styles.fieldLabel} id="account-type-label">Account type</span>
      <nav className={styles.accountChoices} aria-labelledby="account-type-label">
        {accountTypes.map(({ role, label, href }: AccountTypeOption): ReactElement => (
          <Link
            key={role}
            href={href}
            aria-current={role === currentRole ? "page" : undefined}
            className={role === currentRole ? styles.selectedChoice : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
