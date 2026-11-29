import { CalendarDays, Search, ShieldCheck } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { BrandLogo } from "@/components/layout/BrandLogo";
import { AuthHeaderLink } from "./AuthHeaderLink";
import styles from "./auth.module.css";

type Benefit = Readonly<{ icon: LucideIcon; title: string; description: string }>;
const benefits: readonly Benefit[] = [
  { icon: Search, title: "Discover", description: "Find relevant options" },
  { icon: ShieldCheck, title: "Check eligibility", description: "Know what is missing" },
  { icon: CalendarDays, title: "Stay ready", description: "Meet your deadlines" },
];

export function AuthShell({ children }: Readonly<{ children: ReactNode }>): ReactElement {
  return (
    <div className={styles.page}>
      <a href="#auth-content" className="skip-link">Skip to form</a>
      <div className={styles.canvas}>
        <header className={styles.header}>
          <BrandLogo href="/sign-in" />
          <AuthHeaderLink />
        </header>
        <main className={styles.main}>
          <section className={styles.intro} aria-labelledby="intro-heading">
            <p className={styles.eyebrow}>For ITB undergraduates</p>
            <h1 id="intro-heading">Find your next<br />campus opportunity.</h1>
            <p className={styles.description}>Discover scholarships and competitions that fit your profile.<br className={styles.desktopBreak} /> Prepare documents. Stay on top of deadlines.</p>
            <div className={styles.benefits}>
              {benefits.map(({ icon: Icon, title, description }: Benefit): ReactElement => (
                <div className={styles.benefit} key={title}>
                  <span className={styles.benefitIcon}><Icon size={18} strokeWidth={1.7} aria-hidden="true" /></span>
                  <h2>{title}</h2>
                  <p>{description}</p>
                </div>
              ))}
            </div>
          </section>
          <section id="auth-content" className={styles.authCard} aria-label="Your MATCH account" tabIndex={-1}>
            {children}
          </section>
        </main>
      </div>
    </div>
  );
}
