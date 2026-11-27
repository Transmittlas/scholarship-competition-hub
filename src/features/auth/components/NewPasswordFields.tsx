import type { ReactElement } from "react";
import { Field } from "@/components/ui/Field";

export function NewPasswordFields(): ReactElement {
  return (
    <>
      <Field id="password" name="password" label="New password" type="password" placeholder="Create password" autoComplete="new-password" minLength={8} hint="Use at least 8 characters." required />
      <Field id="confirmation" name="confirmation" label="Confirm password" type="password" placeholder="Repeat password" autoComplete="new-password" minLength={8} required />
    </>
  );
}
