import Link from "next/link";
import type { ReactElement } from "react";
import styles from "./brand.module.css";

/** Displays the original MATCH artwork from the supplied visual-system image. */
export function BrandLogo(): ReactElement {
  return <Link href="/sign-in" className={styles.logo} aria-label="MATCH home" />;
}
