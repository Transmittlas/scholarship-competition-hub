"use client";

import type { ReactElement } from "react";
import { documentLabels } from "../student.data";
import { getDocumentProgress } from "../student.logic";
import type { DocumentProgress, Opportunity } from "../student.types";
import { useStudentPreview } from "../StudentPreviewProvider";
import styles from "../student.module.css";

export function ChecklistProgress({ opportunity, readyDocumentIds }: Readonly<{ opportunity: Opportunity; readyDocumentIds: readonly string[] }>): ReactElement {
  const progress: DocumentProgress = getDocumentProgress(opportunity, readyDocumentIds);
  return <div className={styles.progressBlock}><div><span>Document readiness</span><strong>{progress.ready}/{progress.total} ready</strong></div><progress value={progress.ready} max={progress.total} aria-label={`${opportunity.title}: ${progress.ready} of ${progress.total} documents ready`} /></div>;
}

export function DocumentChecklist({ opportunity }: Readonly<{ opportunity: Opportunity }>): ReactElement {
  const { state, toggleDocument } = useStudentPreview();
  return <div className={styles.checklist}>
    <ChecklistProgress opportunity={opportunity} readyDocumentIds={state.readyDocumentIds} />
    {opportunity.documents.map((id: string): ReactElement => <label className={`${styles.checkboxRow} ${styles.documentRow}`} key={id}><input type="checkbox" checked={state.readyDocumentIds.includes(id)} onChange={(): void => { toggleDocument(id); }} /><span>{documentLabels[id]}</span><span aria-hidden="true" className={`${styles.badge} ${state.readyDocumentIds.includes(id) ? styles.open : styles.deadlineBadge}`}>{state.readyDocumentIds.includes(id) ? "Prepared" : "Pending"}</span></label>)}
    <p className={styles.helper}>Changes autosave in this browser. A prepared document is reused across every opportunity that needs it. No document files are uploaded.</p>
  </div>;
}
