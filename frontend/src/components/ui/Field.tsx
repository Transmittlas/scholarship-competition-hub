import type { InputHTMLAttributes, ReactElement, SelectHTMLAttributes, ReactNode } from "react";
import styles from "./ui.module.css";

type FieldProps = Readonly<InputHTMLAttributes<HTMLInputElement> & { id: string; label: string; hint?: string }>;
type SelectFieldProps = Readonly<SelectHTMLAttributes<HTMLSelectElement> & { id: string; label: string; children: ReactNode }>;

export function Field({ id, label, hint, ...props }: FieldProps): ReactElement {
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <input {...props} id={id} className={styles.input} aria-describedby={hint ? `${id}-hint` : undefined} />
      {hint && <p className={styles.hint} id={`${id}-hint`}>{hint}</p>}
    </div>
  );
}

export function SelectField({ id, label, children, ...props }: SelectFieldProps): ReactElement {
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <select {...props} id={id} className={styles.select}>{children}</select>
    </div>
  );
}
