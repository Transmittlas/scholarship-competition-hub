"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactElement, ReactNode } from "react";
import { BrandLogo } from "@/components/layout/BrandLogo";
import { getInitials } from "../student.logic";
import { useStudentPreview } from "../StudentPreviewProvider";
import styles from "../student.module.css";

type NavigationItem = Readonly<{ label: string; href: string }>;
type SidebarItem = NavigationItem & Readonly<{ icon: string }>;
const mainNavigation: readonly NavigationItem[] = [
  { label: "Home", href: "/home" }, { label: "Discover", href: "/opportunities" }, { label: "My Board", href: "/board" }, { label: "Deadlines", href: "/deadlines" },
];
const secondaryNavigation: readonly SidebarItem[] = [
  { label: "My notes", href: "/notes", icon: "/icons/my-notes.svg" },
  { label: "Team", href: "/team", icon: "/icons/team.svg" },
  { label: "Settings", href: "/settings", icon: "/icons/settings.svg" },
];

export function StudentShell({ children }: Readonly<{ children: ReactNode }>): ReactElement {
  const pathname: string = usePathname();
  const { state } = useStudentPreview();
  return (
    <div className={styles.shell} data-page={pathname === "/home" ? "home" : "workspace"}>
      <a className="skip-link" href="#student-content">Skip to content</a>
      <header className={styles.header}>
        <BrandLogo href="/home" />
        <nav className={styles.primaryNavigation} aria-label="Main navigation">
          {mainNavigation.map(({ label, href }: NavigationItem): ReactElement => <Link key={href} href={href} aria-current={pathname === href || pathname.startsWith(`${href}/`) ? "page" : undefined}>{label}</Link>)}
        </nav>
        <Link href="/profile" className={styles.profileLink} aria-label={`Open my profile, ${state.profile.fullName}`} aria-current={pathname === "/profile" ? "page" : undefined}>
          <span className={styles.avatar}>{getInitials(state.profile.fullName)}</span><span>{state.profile.fullName}</span>
        </Link>
      </header>
      <div className={styles.workspace}>
        <aside className={styles.sidebar}>
          <nav aria-label="Personal tools">
            {secondaryNavigation.map(({ label, href, icon }: SidebarItem): ReactElement => <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}><img src={icon} width={24} height={24} alt="" aria-hidden="true" /><span>{label}</span></Link>)}
          </nav>
        </aside>
        <main id="student-content" className={styles.main} tabIndex={-1}>
          <div className={styles.previewNotice}><span className={styles.previewBadge}>Student preview</span><span>Sample opportunities · Changes stay in this browser. No real account or reminders are connected.</span></div>
          {children}
          <footer className={styles.footer}>MATCH · Matching Opportunities for Campus Talents</footer>
        </main>
      </div>
    </div>
  );
}
