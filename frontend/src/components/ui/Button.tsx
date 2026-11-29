import type { ButtonHTMLAttributes, ReactElement, ReactNode } from "react";
import Link from "next/link";
import styles from "./ui.module.css";

type ButtonVariant = "primary" | "secondary";
type ButtonProps = Readonly<ButtonHTMLAttributes<HTMLButtonElement> & { variant: ButtonVariant }>;
type ButtonLinkProps = Readonly<{ href: string; children: ReactNode; variant: ButtonVariant }>;

export function Button({ variant, className, ...props }: ButtonProps): ReactElement {
  return <button {...props} className={[styles.button, styles[variant], className].filter(Boolean).join(" ")} />;
}

export function ButtonLink({ href, children, variant }: ButtonLinkProps): ReactElement {
  return <Link className={`${styles.button} ${styles[variant]}`} href={href}>{children}</Link>;
}
