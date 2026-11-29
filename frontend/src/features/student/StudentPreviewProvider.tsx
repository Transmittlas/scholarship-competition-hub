"use client";

import { createContext, useContext, useEffect, useState } from "react";
import type { ReactElement, ReactNode } from "react";
import { createInitialPreview, createSampleOpportunities, getTodayDate } from "./student.data";
import { isOpenOpportunity, isStudentProfile, parsePreviewState } from "./student.logic";
import type { Opportunity, ReminderPreferences, StudentPreviewState, StudentProfile } from "./student.types";
import styles from "./student.module.css";

type StudentPreview = Readonly<{
  state: StudentPreviewState;
  opportunities: readonly Opportunity[];
  saveProfile: (profile: StudentProfile) => void;
  saveReminders: (reminders: ReminderPreferences) => void;
  saveOpportunity: (id: string) => void;
  removeOpportunity: (id: string) => void;
  saveTeamSize: (id: string, count: number) => void;
  toggleDocument: (id: string) => void;
  saveNotes: (notes: string) => void;
  clearPreview: () => void;
}>;
type PreviewLoadState = Readonly<{ status: "loading" }> | Readonly<{ status: "ready"; data: StudentPreviewState }> | Readonly<{ status: "error"; message: string }>;
const storageKey: string = "match.student-preview.v1";
const StudentPreviewContext = createContext<StudentPreview | null>(null);

function readPreview(): StudentPreviewState {
  const stored: string | null = localStorage.getItem(storageKey);
  if (stored === null) return createInitialPreview(getTodayDate());
  const value: unknown = JSON.parse(stored);
  return parsePreviewState(value);
}

export function StudentPreviewProvider({ children }: Readonly<{ children: ReactNode }>): ReactElement {
  const [loadState, setLoadState] = useState<PreviewLoadState>({ status: "loading" });
  const [storageError, setStorageError] = useState<string | null>(null);

  useEffect((): void => {
    try {
      setLoadState({ status: "ready", data: readPreview() });
    } catch (error: unknown) {
      if (!(error instanceof SyntaxError || error instanceof TypeError || error instanceof DOMException)) throw error;
      console.error("Could not load student preview", { storageKey, error });
      setLoadState({ status: "error", message: "Your saved preview could not be loaded. Check browser storage permissions, or reset this preview." });
    }
  }, []);

  function clearPreview(): void {
    localStorage.removeItem(storageKey);
    setStorageError(null);
    setLoadState({ status: "ready", data: createInitialPreview(getTodayDate()) });
  }

  if (loadState.status === "loading") return <main className={styles.loading} role="status">Opening your MATCH workspace…</main>;
  if (loadState.status === "error") return <main className={styles.loading}><p role="alert">{loadState.message}</p><button type="button" onClick={clearPreview}>Reset preview data</button></main>;

  const state: StudentPreviewState = loadState.data;
  const opportunities: readonly Opportunity[] = createSampleOpportunities(state.anchorDate);

  function commit(nextState: StudentPreviewState): void {
    try {
      localStorage.setItem(storageKey, JSON.stringify(nextState));
    } catch (error: unknown) {
      if (!(error instanceof DOMException)) throw error;
      console.error("Could not save student preview", { storageKey, error });
      setStorageError("Changes could not be saved. Check your browser storage permissions and try again.");
      throw error;
    }
    setStorageError(null);
    setLoadState({ status: "ready", data: nextState });
  }

  function saveProfile(profile: StudentProfile): void {
    if (!isStudentProfile(profile)) throw new TypeError("Please complete all required profile fields with valid values.");
    commit({ ...state, profile });
  }
  function saveReminders(reminders: ReminderPreferences): void { commit({ ...state, reminders }); }
  function saveOpportunity(id: string): void {
    const opportunity: Opportunity | undefined = opportunities.find((item: Opportunity): boolean => item.id === id);
    if (opportunity === undefined || !isOpenOpportunity(opportunity, getTodayDate())) throw new RangeError(`Only open applications can be saved: ${id}`);
    if (state.savedIds.includes(id)) return;
    commit({ ...state, savedIds: [...state.savedIds, id] });
  }
  function removeOpportunity(id: string): void {
    if (!state.savedIds.includes(id)) throw new RangeError(`The opportunity is not on your board: ${id}`);
    commit({ ...state, savedIds: state.savedIds.filter((savedId: string): boolean => savedId !== id) });
  }
  function saveTeamSize(id: string, count: number): void {
    if (!opportunities.some((item: Opportunity): boolean => item.id === id && item.teamRequirement !== null)) throw new RangeError(`This opportunity does not require a team: ${id}`);
    if (!Number.isInteger(count) || count < 0 || count > 50) throw new RangeError("Team size must be a whole number between 0 and 50.");
    commit({ ...state, teamSizes: { ...state.teamSizes, [id]: count } });
  }
  function toggleDocument(id: string): void {
    if (!opportunities.some((item: Opportunity): boolean => item.documents.includes(id))) throw new RangeError(`Unknown preview document: ${id}`);
    commit({ ...state, readyDocumentIds: state.readyDocumentIds.includes(id) ? state.readyDocumentIds.filter((readyId: string): boolean => readyId !== id) : [...state.readyDocumentIds, id] });
  }
  function saveNotes(notes: string): void { commit({ ...state, notes }); }

  return <StudentPreviewContext.Provider value={{ state, opportunities, saveProfile, saveReminders, saveOpportunity, removeOpportunity, saveTeamSize, toggleDocument, saveNotes, clearPreview }}>
    {storageError && <div className={styles.storageError} role="alert">{storageError}</div>}
    {children}
  </StudentPreviewContext.Provider>;
}

export function useStudentPreview(): StudentPreview {
  const context: StudentPreview | null = useContext(StudentPreviewContext);
  if (context === null) throw new Error("Student views must be rendered inside StudentPreviewProvider.");
  return context;
}
