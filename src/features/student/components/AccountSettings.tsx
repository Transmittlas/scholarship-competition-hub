"use client";

import { Bell, ChevronRight, LockKeyhole, Mail, ShieldCheck, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { ChangeEvent, FormEvent, ReactElement } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { useStudentPreview } from "../StudentPreviewProvider";
import styles from "../student.module.css";

export function AccountSettings(): ReactElement {
  const { state, saveReminders, clearPreview } = useStudentPreview();
  const router = useRouter();
  const [sevenDays, setSevenDays] = useState<boolean>(state.reminders.sevenDays);
  const [threeDays, setThreeDays] = useState<boolean>(state.reminders.threeDays);
  const [oneDay, setOneDay] = useState<boolean>(state.reminders.oneDay);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string>("");
  const emailDialog = useRef<HTMLDialogElement | null>(null);
  const deleteDialog = useRef<HTMLDialogElement | null>(null);

  function handleSave(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    saveReminders({ sevenDays, threeDays, oneDay });
    setFeedback("Reminder preferences saved in this browser. No reminder emails are sent in this preview.");
  }

  function handleClearPreview(): void {
    if (confirmation !== "DELETE") throw new TypeError("Type DELETE to confirm clearing this preview's data.");
    clearPreview();
    deleteDialog.current?.close();
    router.push("/sign-in");
  }

  return <>
    <div className={styles.pageHeading}><div><p className={styles.eyebrow}>Make MATCH yours</p><h1>Account settings</h1><p>Your account, your reminders, your privacy.</p></div></div>
    <div className={styles.settingsLayout}>
      <div className={styles.surface}>
        <section className={styles.settingsSection} aria-labelledby="account-security-heading"><div className={styles.settingsHeading}><span className={styles.metricIcon}><LockKeyhole size={20} aria-hidden="true" /></span><div><h2 id="account-security-heading">Account &amp; security</h2><p>Keep your account details up to date.</p></div></div>
          <button type="button" className={styles.settingRow} onClick={(): void => { emailDialog.current?.showModal(); }}><Mail size={20} aria-hidden="true" /><span>Email address<small>marvel@std.stei.itb.ac.id · Sample account</small></span><ChevronRight size={18} aria-hidden="true" /></button>
          <Link href="/forgot-password" className={styles.settingRow}><LockKeyhole size={20} aria-hidden="true" /><span>Change password<small>Request a secure password reset link.</small></span><ChevronRight size={18} aria-hidden="true" /></Link>
        </section>
        <section className={styles.settingsSection} aria-labelledby="reminders-heading"><div className={styles.settingsHeading}><span className={styles.metricIcon}><Bell size={20} aria-hidden="true" /></span><div><h2 id="reminders-heading">Reminder preferences</h2><p>Choose when you want a nudge before a deadline.</p></div></div>
          <form onSubmit={handleSave} className={styles.reminderForm}>
            <label className={styles.checkboxRow}><input type="checkbox" checked={sevenDays} onChange={(event: ChangeEvent<HTMLInputElement>): void => { setSevenDays(event.currentTarget.checked); setFeedback(null); }} /><span>7 days before deadline <small>(H-7)</small></span></label>
            <label className={styles.checkboxRow}><input type="checkbox" checked={threeDays} onChange={(event: ChangeEvent<HTMLInputElement>): void => { setThreeDays(event.currentTarget.checked); setFeedback(null); }} /><span>3 days before deadline <small>(H-3)</small></span></label>
            <label className={styles.checkboxRow}><input type="checkbox" checked={oneDay} onChange={(event: ChangeEvent<HTMLInputElement>): void => { setOneDay(event.currentTarget.checked); setFeedback(null); }} /><span>1 day before deadline <small>(H-1)</small></span></label>
            {feedback && <p className={styles.successNotice} role="status">{feedback}</p>}
            <div className={styles.formActions}><Button type="submit" variant="primary">Save preferences</Button></div>
          </form>
        </section>
        <section className={styles.settingsSection} aria-labelledby="privacy-heading"><div className={styles.settingsHeading}><span className={styles.metricIcon}><ShieldCheck size={20} aria-hidden="true" /></span><div><h2 id="privacy-heading">Privacy</h2><p>Prepare your applications without uploading personal files.</p></div></div><p className={styles.muted}>MATCH tracks whether documents are ready. It does not store the document files themselves. Your GPA stays a range and household income is optional.</p><Link href="/profile" className={styles.textLink}>Review my profile</Link></section>
        <section className={styles.settingsSection} aria-labelledby="delete-heading"><h2 id="delete-heading" className={styles.dangerText}>Delete account</h2><p className={styles.muted}>Account deletion will remove your personal data once a real account is connected. In this preview, you can only clear the data saved on this browser.</p><button type="button" className={styles.dangerButton} onClick={(): void => { setConfirmation(""); deleteDialog.current?.showModal(); }}><Trash2 size={17} aria-hidden="true" />Delete account</button></section>
      </div>
      <aside className={styles.settingsAside}><ShieldCheck size={28} aria-hidden="true" /><h2>A little less data.<br />A little more peace of mind.</h2><p>Only share what helps you find the right opportunities. Optional fields can stay blank.</p><ButtonLink href="/profile" variant="secondary">Edit my profile</ButtonLink></aside>
    </div>
    <dialog ref={emailDialog} className={styles.dialog} aria-labelledby="email-dialog-title"><h2 id="email-dialog-title">Email address</h2><p className={styles.muted}>marvel@std.stei.itb.ac.id</p><p>This is the sample student's email. A real email change will require verification; no email address is changed from this preview.</p><Button type="button" variant="secondary" onClick={(): void => { emailDialog.current?.close(); }}>Close</Button></dialog>
    <dialog ref={deleteDialog} className={styles.dialog} aria-labelledby="delete-dialog-title"><h2 id="delete-dialog-title">Delete account</h2><p>You are using a local preview. This action clears only its saved profile, document checklist, notes, and reminder preferences from this browser. No real account is deleted.</p><Field id="delete-confirmation" label="Type DELETE to clear preview data" type="text" value={confirmation} onChange={(event: ChangeEvent<HTMLInputElement>): void => { setConfirmation(event.currentTarget.value); }} autoComplete="off" /><div className={styles.formActions}><Button type="button" variant="secondary" onClick={(): void => { deleteDialog.current?.close(); }}>Cancel</Button><button type="button" className={styles.dangerButton} disabled={confirmation !== "DELETE"} onClick={handleClearPreview}>Clear preview data</button></div></dialog>
  </>;
}
