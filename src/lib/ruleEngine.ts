import type {
  EligibilityStatus,
  EnrollmentStatus,
  IncomeBracket,
  PublicProfile,
  Requirement,
  RequirementEvaluation,
} from '@/types/database';

const INCOME_BRACKET_ORDER: Record<IncomeBracket, number> = {
  low: 0,
  middle_low: 1,
  middle: 2,
  high: 3,
};

const INCOME_BRACKET_LABELS: Record<IncomeBracket, string> = {
  low: 'Low',
  middle_low: 'Middle-Low',
  middle: 'Middle',
  high: 'High',
};

const ENROLLMENT_LABELS: Record<EnrollmentStatus, string> = {
  active: 'Active',
  leave: 'On Leave',
  graduated: 'Graduated',
};

interface EvaluationOutcome {
  status: EligibilityStatus;
  reason: string;
}

/**
 * Casts numeric or DECIMAL string values from MariaDB (`mysql2`) to a finite number.
 * Rejects null, undefined, booleans, and blank strings (since `Number('') === 0`).
 */
function toFiniteNumber(value: unknown): number | null {
  if (value === null || value === undefined || typeof value === 'boolean') {
    return null;
  }
  if (typeof value === 'string' && value.trim() === '') {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Safely parses a `requirements.value` column that may arrive as a JSON string from MariaDB.
 */
function parseRequirementValue(raw: unknown): Record<string, unknown> | null {
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    if (raw.trim() === '') {
      return null;
    }
    try {
      parsed = JSON.parse(raw);
    } catch {
      return null;
    }
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return null;
  }

  return parsed as Record<string, unknown>;
}

function isEnrollmentStatus(value: unknown): value is EnrollmentStatus {
  return typeof value === 'string' && value in ENROLLMENT_LABELS;
}

function isIncomeBracket(value: unknown): value is IncomeBracket {
  return typeof value === 'string' && value in INCOME_BRACKET_ORDER;
}

function evaluateGpa(
  profile: PublicProfile | null | undefined,
  value: Record<string, unknown> | null,
): EvaluationOutcome {
  const requiredMin = toFiniteNumber(value?.min);
  if (requiredMin === null) {
    return {
      status: 'unknown',
      reason: 'Minimum GPA requirement could not be parsed.',
    };
  }

  const gpaMin = profile ? toFiniteNumber(profile.gpa_min) : null;
  const gpaMax = profile ? toFiniteNumber(profile.gpa_max) : null;

  if (gpaMin === null || gpaMax === null) {
    return {
      status: 'unknown',
      reason: `Your GPA range is not complete in your profile (minimum required: ${requiredMin.toFixed(2)}).`,
    };
  }

  if (gpaMin > gpaMax) {
    return {
      status: 'unknown',
      reason: `Your profile GPA range (${gpaMin.toFixed(2)}–${gpaMax.toFixed(2)}) is invalid.`,
    };
  }

  if (gpaMin >= requiredMin) {
    return {
      status: 'met',
      reason: `Your GPA range (${gpaMin.toFixed(2)}–${gpaMax.toFixed(2)}) meets the minimum requirement of ${requiredMin.toFixed(2)}.`,
    };
  }

  if (gpaMax < requiredMin) {
    return {
      status: 'not_met',
      reason: `Your GPA range (${gpaMin.toFixed(2)}–${gpaMax.toFixed(2)}) is below the minimum requirement of ${requiredMin.toFixed(2)}.`,
    };
  }

  return {
    status: 'unknown',
    reason: `Your GPA range (${gpaMin.toFixed(2)}–${gpaMax.toFixed(2)}) spans the required minimum of ${requiredMin.toFixed(2)}.`,
  };
}

function formatSemesterRange(min: number | null, max: number | null): string {
  if (min !== null && max !== null) {
    return min === max ? `semester ${min}` : `semesters ${min}–${max}`;
  }
  if (min !== null) {
    return `semester ${min} or above`;
  }
  return `semester ${max} or below`;
}

function evaluateSemester(
  profile: PublicProfile | null | undefined,
  value: Record<string, unknown> | null,
): EvaluationOutcome {
  const min = toFiniteNumber(value?.min);
  const max = toFiniteNumber(value?.max);

  if (min === null && max === null) {
    return {
      status: 'unknown',
      reason: 'Semester requirement could not be parsed.',
    };
  }

  if (min !== null && max !== null && min > max) {
    return {
      status: 'unknown',
      reason: 'Semester requirement range is invalid.',
    };
  }

  const semester = profile ? toFiniteNumber(profile.semester) : null;
  const requiredLabel = formatSemesterRange(min, max);

  if (semester === null) {
    return {
      status: 'unknown',
      reason: `Your current semester is not set in your profile (required: ${requiredLabel}).`,
    };
  }

  if (min !== null && semester < min) {
    return {
      status: 'not_met',
      reason: `Your current semester (${semester}) is below the required minimum of semester ${min}.`,
    };
  }

  if (max !== null && semester > max) {
    return {
      status: 'not_met',
      reason: `Your current semester (${semester}) exceeds the maximum allowed semester ${max}.`,
    };
  }

  return {
    status: 'met',
    reason: `Your current semester (${semester}) meets the requirement (${requiredLabel}).`,
  };
}

function evaluateFaculty(
  profile: PublicProfile | null | undefined,
  value: Record<string, unknown> | null,
): EvaluationOutcome {
  const rawAllowed = value?.allowed;
  if (!Array.isArray(rawAllowed)) {
    return {
      status: 'unknown',
      reason: 'Eligible faculties could not be parsed.',
    };
  }

  const allowed = rawAllowed
    .filter((item): item is string => typeof item === 'string' && item.trim() !== '')
    .map((item) => item.trim());

  if (allowed.length === 0) {
    return {
      status: 'unknown',
      reason: 'Eligible faculties are not specified.',
    };
  }

  const faculty = profile?.faculty?.trim() ?? '';
  if (!faculty) {
    return {
      status: 'unknown',
      reason: `Your faculty is not set in your profile (eligible: ${allowed.join(', ')}).`,
    };
  }

  const normalizedFaculty = faculty.toLowerCase();
  const isAllowed = allowed.some((entry) => entry.toLowerCase() === normalizedFaculty);

  if (isAllowed) {
    return {
      status: 'met',
      reason: `Your faculty (${faculty}) is eligible (${allowed.join(', ')}).`,
    };
  }

  return {
    status: 'not_met',
    reason: `Your faculty (${faculty}) is not among the eligible faculties (${allowed.join(', ')}).`,
  };
}

function evaluateEnrollment(
  profile: PublicProfile | null | undefined,
  value: Record<string, unknown> | null,
): EvaluationOutcome {
  const required = value?.required;
  if (!isEnrollmentStatus(required)) {
    return {
      status: 'unknown',
      reason: 'Enrollment status requirement could not be parsed.',
    };
  }

  const enrollment = profile?.enrollment;
  if (!isEnrollmentStatus(enrollment)) {
    return {
      status: 'unknown',
      reason: `Your enrollment status is not set in your profile (required: ${ENROLLMENT_LABELS[required]}).`,
    };
  }

  if (enrollment === required) {
    return {
      status: 'met',
      reason: `Your enrollment status (${ENROLLMENT_LABELS[enrollment]}) matches the required status (${ENROLLMENT_LABELS[required]}).`,
    };
  }

  return {
    status: 'not_met',
    reason: `Your enrollment status (${ENROLLMENT_LABELS[enrollment]}) does not match the required status (${ENROLLMENT_LABELS[required]}).`,
  };
}

function evaluateIncomeBracket(
  profile: PublicProfile | null | undefined,
  value: Record<string, unknown> | null,
): EvaluationOutcome {
  const maxBracket = value?.max_bracket;
  if (!isIncomeBracket(maxBracket)) {
    return {
      status: 'unknown',
      reason: 'Income bracket requirement could not be parsed.',
    };
  }

  const userBracket = profile?.income_bracket;
  if (!isIncomeBracket(userBracket)) {
    return {
      status: 'unknown',
      reason: `Your household income bracket is not set in your profile (maximum allowed: ${INCOME_BRACKET_LABELS[maxBracket]}).`,
    };
  }

  if (INCOME_BRACKET_ORDER[userBracket] <= INCOME_BRACKET_ORDER[maxBracket]) {
    return {
      status: 'met',
      reason: `Your income bracket (${INCOME_BRACKET_LABELS[userBracket]}) is within the maximum allowed bracket (${INCOME_BRACKET_LABELS[maxBracket]}).`,
    };
  }

  return {
    status: 'not_met',
    reason: `Your income bracket (${INCOME_BRACKET_LABELS[userBracket]}) exceeds the maximum allowed bracket (${INCOME_BRACKET_LABELS[maxBracket]}).`,
  };
}

function evaluateTeamSize(value: Record<string, unknown> | null): EvaluationOutcome {
  const min = toFiniteNumber(value?.min);
  const max = toFiniteNumber(value?.max);

  if (min !== null && max !== null && min <= max) {
    const label =
      min === max ? `${min} ${min === 1 ? 'member' : 'members'}` : `${min}–${max} members`;
    return {
      status: 'unknown',
      reason: `Requires a team of ${label}, which cannot be verified from your individual profile.`,
    };
  }

  return {
    status: 'unknown',
    reason: 'Team size requirement cannot be verified from your individual profile.',
  };
}

/**
 * Deterministically evaluates a single eligibility requirement against a student's profile.
 */
export function evaluateRequirement(
  profile: PublicProfile | null | undefined,
  requirement: Requirement,
): RequirementEvaluation {
  if (requirement.type === 'free_text') {
    return {
      requirement_id: requirement.id,
      type: requirement.type,
      status: 'unknown',
      reason: requirement.original_text || 'Manual review required for this requirement.',
      original_text: requirement.original_text,
    };
  }

  const parsedValue = parseRequirementValue(requirement.value);
  let outcome: EvaluationOutcome;

  switch (requirement.type) {
    case 'gpa':
      outcome = evaluateGpa(profile, parsedValue);
      break;
    case 'semester':
      outcome = evaluateSemester(profile, parsedValue);
      break;
    case 'faculty':
      outcome = evaluateFaculty(profile, parsedValue);
      break;
    case 'enrollment':
      outcome = evaluateEnrollment(profile, parsedValue);
      break;
    case 'income_bracket':
      outcome = evaluateIncomeBracket(profile, parsedValue);
      break;
    case 'team_size':
      outcome = evaluateTeamSize(parsedValue);
      break;
    default:
      outcome = {
        status: 'unknown',
        reason: requirement.original_text || 'Requirement type cannot be automatically evaluated.',
      };
      break;
  }

  return {
    requirement_id: requirement.id,
    type: requirement.type,
    status: outcome.status,
    reason: outcome.reason,
    original_text: requirement.original_text,
  };
}

/**
 * Deterministically evaluates all requirements for an opportunity against a student's profile.
 */
export function evaluateRequirements(
  profile: PublicProfile | null | undefined,
  requirements: readonly Requirement[],
): RequirementEvaluation[] {
  return requirements.map((requirement) => evaluateRequirement(profile, requirement));
}
