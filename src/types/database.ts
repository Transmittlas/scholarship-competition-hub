// types/database.ts
// Strict TypeScript definitions matching db/schema.sql (MariaDB)

export type UserRole = 'student' | 'contributor';
export type IncomeBracket = 'low' | 'middle_low' | 'middle' | 'high';
export type EnrollmentStatus = 'active' | 'leave' | 'graduated';
export type OpportunityType = 'scholarship' | 'competition';
export type OpportunityStatus = 'draft' | 'published';
export type ApplicationStatus = 'saved' | 'submitted';

export type RequirementType =
  | 'gpa'
  | 'semester'
  | 'faculty'
  | 'enrollment'
  | 'income_bracket'
  | 'team_size'
  | 'free_text';

// Discriminated union for structured requirements.value JSON column
export type RequirementValueMap = {
  gpa: { min: number };
  semester: { min?: number; max?: number };
  faculty: { allowed: string[] };
  enrollment: { required: EnrollmentStatus };
  income_bracket: { max_bracket: IncomeBracket };
  team_size: { min: number; max: number };
  free_text: Record<string, never>;
};

export type RequirementValue<T extends RequirementType = RequirementType> =
  RequirementValueMap[T];

// 1. profiles
export interface Profile {
  id: string; // CHAR(36) UUID
  email: string;
  password_hash: string;
  full_name: string;
  role: UserRole;
  faculty: string | null;
  study_program: string | null;
  semester: number | null; // TINYINT UNSIGNED
  gpa_min: number | null; // DECIMAL(3, 2) - note: mysql2 may return string unless cast
  gpa_max: number | null; // DECIMAL(3, 2) - note: mysql2 may return string unless cast
  income_bracket: IncomeBracket | null;
  enrollment: EnrollmentStatus | null;
  clash_window_days: number; // TINYINT UNSIGNED, default 3
  created_at: Date | string;
  updated_at: Date | string;
}

export type PublicProfile = Omit<Profile, 'password_hash'>;

// 2. opportunities
export interface Opportunity {
  id: string; // CHAR(36) UUID
  title: string;
  type: OpportunityType;
  deadline: Date | string;
  source_url: string;
  status: OpportunityStatus;
  is_team: boolean; // TINYINT(1) in MariaDB
  team_min: number | null;
  team_max: number | null;
  created_by: string;
  confirmed_by: string | null;
  last_confirmed_at: Date | string | null;
  created_at: Date | string;
}

// 3. requirements
export interface Requirement<T extends RequirementType = RequirementType> {
  id: string; // CHAR(36) UUID
  opportunity_id: string;
  type: T;
  value: RequirementValue<T>;
  original_text: string;
}

// 4. document_types
export interface DocumentType {
  id: number; // SMALLINT UNSIGNED AUTO_INCREMENT
  name: string;
  description: string | null;
}

// 5. opportunity_documents
export interface OpportunityDocument {
  opportunity_id: string;
  document_type_id: number;
  is_required: boolean;
}

// 6. student_documents
export interface StudentDocument {
  user_id: string;
  document_type_id: number;
  is_ready: boolean;
  updated_at: Date | string;
}

// 7. saved_applications
export interface SavedApplication {
  id: string; // CHAR(36) UUID
  user_id: string;
  opportunity_id: string;
  status: ApplicationStatus;
  note: string | null;
  created_at: Date | string;
}

// 8. reminder_log
export interface ReminderLog {
  id: number; // BIGINT UNSIGNED AUTO_INCREMENT
  saved_application_id: string;
  days_before: number;
  sent_at: Date | string;
}

// Eligibility Rule Engine Types
export type EligibilityStatus = 'met' | 'not_met' | 'unknown';

export interface RequirementEvaluation {
  requirement_id: string;
  type: RequirementType;
  status: EligibilityStatus;
  reason: string;
  original_text: string;
}

// Database Schema Map (useful for Kysely / query helpers)
export interface Database {
  profiles: Profile;
  opportunities: Opportunity;
  requirements: Requirement;
  document_types: DocumentType;
  opportunity_documents: OpportunityDocument;
  student_documents: StudentDocument;
  saved_applications: SavedApplication;
  reminder_log: ReminderLog;
}
