"use client";

import { ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { ChangeEvent, FormEvent, ReactElement } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Field, SelectField } from "@/components/ui/Field";
import { FormValidationError, readRequiredField } from "@/features/auth/auth.validation";
import { getTodayDate, gpaOptions, incomeOptions } from "../student.data";
import { getExpectedSemester, getInitials, isStudentProfile } from "../student.logic";
import { useStudentPreview } from "../StudentPreviewProvider";
import styles from "../student.module.css";

export function StudentProfileForm(): ReactElement {
  const { state, saveProfile } = useStudentPreview();
  const [entryYear, setEntryYear] = useState<string>(String(state.profile.entryYear));
  const [semester, setSemester] = useState<string>(String(state.profile.semester));
  const [feedback, setFeedback] = useState<Readonly<{ status: "success" | "error"; message: string }> | null>(null);
  const today: string = getTodayDate();
  const year: number = Number(today.slice(0, 4));
  const maximumEntryYear: number = Number(today.slice(5, 7)) >= 8 ? year : year - 1;
  const expectedSemester: number = getExpectedSemester(Number(entryYear), today);
  const unusualSemester: boolean = entryYear !== "" && semester !== "" && Number(entryYear) <= maximumEntryYear && Number(semester) !== expectedSemester;

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const data: FormData = new FormData(event.currentTarget);
    try {
      const profile: unknown = {
        fullName: readRequiredField(data, "fullName").trim(), studyProgram: readRequiredField(data, "studyProgram").trim(), faculty: readRequiredField(data, "faculty").trim(),
        entryYear: Number(entryYear), semester: Number(semester), gpaRange: data.get("gpaRange"), incomeRange: data.get("incomeRange"),
      };
      if (!isStudentProfile(profile) || profile.entryYear > maximumEntryYear) throw new FormValidationError("Please check your entry year, semester, and required profile fields.");
      saveProfile(profile);
      setFeedback({ status: "success", message: "Profile saved in this browser. Your sample recommendations have been updated." });
    } catch (error: unknown) {
      if (!(error instanceof FormValidationError || error instanceof DOMException)) throw error;
      setFeedback({ status: "error", message: error instanceof DOMException ? "Your profile could not be saved. Check browser storage permissions and try again." : error.message });
    }
  }

  return <>
    <div className={styles.pageHeading}><div><p className={styles.eyebrow}>A profile that works for you</p><h1>My profile</h1><p>Tell us a little about yourself. We will help you find a better fit.</p></div><Link href="/home" className={styles.textLink}>Back to Home</Link></div>
    <section className={`${styles.surface} ${styles.profileSurface}`} aria-label="Student profile">
      <div className={styles.profileIdentity}><span className={styles.largeAvatar}>{getInitials(state.profile.fullName)}</span><div><h2>{state.profile.fullName}</h2><p>ITB undergraduate · Class of {state.profile.entryYear}</p><span className={`${styles.badge} ${styles.open}`}>S1 / Undergraduate</span></div></div>
      <form className={styles.profileForm} onSubmit={handleSubmit}>
        <div className={styles.formGrid}>
          <Field id="fullName" name="fullName" label="Full name" type="text" autoComplete="name" defaultValue={state.profile.fullName} maxLength={80} required />
          <Field id="studyProgram" name="studyProgram" label="Study program" type="text" defaultValue={state.profile.studyProgram} placeholder="e.g. Informatics" maxLength={100} required />
          <Field id="faculty" name="faculty" label="Faculty / school" type="text" defaultValue={state.profile.faculty} placeholder="e.g. STEI" maxLength={100} required />
          <Field id="entryYear" name="entryYear" label="Entry year" type="number" min={2000} max={maximumEntryYear} step={1} value={entryYear} onChange={(event: ChangeEvent<HTMLInputElement>): void => { setEntryYear(event.currentTarget.value); }} required />
          <Field id="semester" name="semester" label="Current semester" type="number" min={1} max={14} step={1} value={semester} onChange={(event: ChangeEvent<HTMLInputElement>): void => { setSemester(event.currentTarget.value); }} hint="You can update this manually each semester." required />
          <SelectField id="gpaRange" name="gpaRange" label="GPA range" defaultValue={state.profile.gpaRange}>{gpaOptions.map((option): ReactElement => <option value={option.value} key={option.value}>{option.label}</option>)}</SelectField>
          <div className={styles.fullWidth}><SelectField id="incomeRange" name="incomeRange" label="Household income range (optional)" defaultValue={state.profile.incomeRange}>{incomeOptions.map((option): ReactElement => <option value={option.value} key={option.value}>{option.label}</option>)}</SelectField><p className={styles.helper}>Combined monthly parent or guardian income. You can leave this private; matching may need your review.</p></div>
        </div>
        {unusualSemester && <p className={styles.warning} role="status">An entry year of {entryYear} typically corresponds to semester {expectedSemester}. Check both values; you can keep a different semester if it reflects your studies.</p>}
        {feedback && <p className={feedback.status === "success" ? styles.successNotice : styles.errorNotice} role={feedback.status === "success" ? "status" : "alert"}>{feedback.message}</p>}
        <div className={styles.formActions}><Button type="submit" variant="primary">Save profile</Button><ButtonLink href="/settings" variant="secondary">Account settings</ButtonLink></div>
      </form>
      <div className={styles.privacyNote}><ShieldCheck size={20} aria-hidden="true" /><p>Your GPA is a range, not an exact number. A profile photo is optional; your initials are used here.</p></div>
    </section>
  </>;
}
