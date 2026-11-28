"use client";

import { useRef } from "react";
import type { ReactElement } from "react";
import { Button } from "@/components/ui/Button";
import type { Opportunity } from "../student.types";
import { useStudentPreview } from "../StudentPreviewProvider";
import styles from "../student.module.css";

export function RemoveOpportunityButton({ opportunity }: Readonly<{ opportunity: Opportunity }>): ReactElement {
  const dialog = useRef<HTMLDialogElement | null>(null);
  const { removeOpportunity } = useStudentPreview();
  function handleRemove(): void { dialog.current?.close(); removeOpportunity(opportunity.id); }
  return <><button type="button" className={styles.removeLink} aria-label={`Remove ${opportunity.title} from board`} onClick={(): void => { dialog.current?.showModal(); }}>Remove</button><dialog ref={dialog} className={styles.dialog} aria-labelledby={`remove-${opportunity.id}`}><h2 id={`remove-${opportunity.id}`}>Remove saved opportunity?</h2><p><strong>{opportunity.title}</strong> will leave your board and deadline list. Shared document readiness and personal notes will be kept.</p><div className={styles.formActions}><Button type="button" variant="secondary" onClick={(): void => { dialog.current?.close(); }}>Cancel</Button><button type="button" className={styles.dangerButton} onClick={handleRemove}>Remove opportunity</button></div></dialog></>;
}
