import Link from "next/link";
import type { ReactElement } from "react";
import styles from "./brand.module.css";

/** Displays the original MATCH artwork from the supplied visual-system image. */
export function BrandLogo({ href }: Readonly<{ href: string }>): ReactElement {
  return <Link href={href} className={styles.logo} aria-label="MATCH home" />;
}
