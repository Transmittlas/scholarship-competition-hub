import type { RowDataPacket } from 'mysql2/promise';
import { getDbPool } from '@/lib/db';
import { evaluateRequirements } from '@/lib/ruleEngine';
import type {
  EligibilityStatus,
  Opportunity,
  OpportunityStatus,
  OpportunityType,
  PublicProfile,
  Requirement,
  RequirementEvaluation,
  RequirementType,
  RequirementValue,
} from '@/types/database';

export interface OpportunityFilterParams {
  q?: string;
  type?: 'all' | OpportunityType;
  deadline?: 'all' | 'open' | 'week' | 'month';
  participation?: 'all' | 'individual' | 'team';
  eligibility?: 'all' | EligibilityStatus;
  sort?: 'deadline_asc' | 'deadline_desc' | 'confirmed_desc';
}

export interface OpportunityListItem extends Opportunity {
  evaluations: RequirementEvaluation[];
  overallStatus: EligibilityStatus;
  requirementCount: number;
}

export interface RequiredDocumentItem {
  document_type_id: number;
  name: string;
  description: string | null;
  is_required: boolean;
  is_ready: boolean | null;
}

export interface OpportunityDetailData {
  opportunity: Opportunity;
  requirements: Requirement[];
  evaluations: RequirementEvaluation[];
  overallStatus: EligibilityStatus;
  documents: RequiredDocumentItem[];
  isSaved: boolean;
}

interface OpportunityRow extends RowDataPacket {
  id: string;
  title: string;
  type: OpportunityType;
  deadline: Date | string;
  source_url: string;
  status: OpportunityStatus;
  is_team: number | boolean;
  team_min: number | null;
  team_max: number | null;
  created_by: string;
  confirmed_by: string | null;
  last_confirmed_at: Date | string | null;
  created_at: Date | string;
}

interface RequirementRow extends RowDataPacket {
  id: string;
  opportunity_id: string;
  type: RequirementType;
  value: unknown;
  original_text: string;
}

interface OpportunityDocumentRow extends RowDataPacket {
  document_type_id: number;
  name: string;
  description: string | null;
  is_required: number | boolean;
  is_ready: number | boolean | null;
}

interface SavedRow extends RowDataPacket {
  id: string;
}

function serializeDate(value: Date | string | null): string | null {
  if (value === null) {
    return null;
  }
  return value instanceof Date ? value.toISOString() : value;
}

function mapOpportunityRow(row: OpportunityRow): Opportunity {
  return {
    id: row.id,
    title: row.title,
    type: row.type,
    deadline:
      row.deadline instanceof Date
        ? row.deadline.toISOString()
        : row.deadline,
    source_url: row.source_url,
    status: row.status,
    is_team: Boolean(row.is_team),
    team_min: row.team_min !== null ? Number(row.team_min) : null,
    team_max: row.team_max !== null ? Number(row.team_max) : null,
    created_by: row.created_by,
    confirmed_by: row.confirmed_by,
    last_confirmed_at: serializeDate(row.last_confirmed_at),
    created_at:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : row.created_at,
  };
}

function parseJsonValue<T extends RequirementType>(raw: unknown): RequirementValue<T> {
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as RequirementValue<T>;
    } catch {
      return {} as RequirementValue<T>;
    }
  }
  if (typeof raw === 'object' && raw !== null) {
    return raw as RequirementValue<T>;
  }
  return {} as RequirementValue<T>;
}

function mapRequirementRow(row: RequirementRow): Requirement {
  return {
    id: row.id,
    opportunity_id: row.opportunity_id,
    type: row.type,
    value: parseJsonValue(row.value),
    original_text: row.original_text,
  };
}

export function summarizeEligibility(
  evaluations: readonly RequirementEvaluation[],
): EligibilityStatus {
  if (evaluations.some((item) => item.status === 'not_met')) {
    return 'not_met';
  }
  if (evaluations.some((item) => item.status === 'unknown')) {
    return 'unknown';
  }
  return 'met';
}

export async function listPublishedOpportunities(
  filters: OpportunityFilterParams,
  profile: PublicProfile | null,
): Promise<{
  items: OpportunityListItem[];
  error: string | null;
}> {
  const pool = getDbPool();
  if (!pool) {
    return {
      items: [],
      error: 'Database configuration (DATABASE_URL) is missing.',
    };
  }

  try {
    const whereClauses: string[] = ["status = 'published'"];
    const params: (string | number)[] = [];

    const queryText = filters.q?.trim();
    if (queryText) {
      whereClauses.push('(title LIKE ? OR source_url LIKE ?)');
      const likeTerm = `%${queryText}%`;
      params.push(likeTerm, likeTerm);
    }

    if (filters.type === 'scholarship' || filters.type === 'competition') {
      whereClauses.push('type = ?');
      params.push(filters.type);
    }

    if (filters.participation === 'individual') {
      whereClauses.push('is_team = 0');
    } else if (filters.participation === 'team') {
      whereClauses.push('is_team = 1');
    }

    if (filters.deadline === 'open') {
      whereClauses.push('deadline >= NOW()');
    } else if (filters.deadline === 'week') {
      whereClauses.push(
        'deadline >= NOW() AND deadline <= DATE_ADD(NOW(), INTERVAL 7 DAY)',
      );
    } else if (filters.deadline === 'month') {
      whereClauses.push(
        'deadline >= NOW() AND deadline <= DATE_ADD(NOW(), INTERVAL 30 DAY)',
      );
    }

    let orderBy = 'deadline ASC';
    if (filters.sort === 'deadline_desc') {
      orderBy = 'deadline DESC';
    } else if (filters.sort === 'confirmed_desc') {
      orderBy = 'last_confirmed_at IS NULL ASC, last_confirmed_at DESC, deadline ASC';
    }

    const sql = `
      SELECT
        id,
        title,
        type,
        deadline,
        source_url,
        status,
        is_team,
        team_min,
        team_max,
        created_by,
        confirmed_by,
        last_confirmed_at,
        created_at
      FROM opportunities
      WHERE ${whereClauses.join(' AND ')}
      ORDER BY ${orderBy}
    `;

    const [oppRows] = await pool.query<OpportunityRow[]>(sql, params);
    const opportunities = oppRows.map(mapOpportunityRow);

    if (opportunities.length === 0) {
      return { items: [], error: null };
    }

    const oppIds = opportunities.map((opp) => opp.id);
    const placeholders = oppIds.map(() => '?').join(', ');

    const [reqRows] = await pool.query<RequirementRow[]>(
      `SELECT id, opportunity_id, type, value, original_text
       FROM requirements
       WHERE opportunity_id IN (${placeholders})`,
      oppIds,
    );

    const reqsByOpp = new Map<string, Requirement[]>();
    for (const row of reqRows) {
      const mapped = mapRequirementRow(row);
      const list = reqsByOpp.get(mapped.opportunity_id) ?? [];
      list.push(mapped);
      reqsByOpp.set(mapped.opportunity_id, list);
    }

    let items: OpportunityListItem[] = opportunities.map((opp) => {
      const reqs = reqsByOpp.get(opp.id) ?? [];
      const evaluations = evaluateRequirements(profile, reqs);
      const overallStatus = summarizeEligibility(evaluations);
      return {
        ...opp,
        evaluations,
        overallStatus,
        requirementCount: reqs.length,
      };
    });

    if (
      filters.eligibility === 'met' ||
      filters.eligibility === 'not_met' ||
      filters.eligibility === 'unknown'
    ) {
      items = items.filter((item) => item.overallStatus === filters.eligibility);
    }

    return { items, error: null };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unable to load opportunities.';
    return {
      items: [],
      error: `Unable to query opportunities from the database (${message}).`,
    };
  }
}

export async function getOpportunityDetail(
  id: string,
  profile: PublicProfile | null,
): Promise<{
  detail: OpportunityDetailData | null;
  error: string | null;
}> {
  const pool = getDbPool();
  if (!pool) {
    return {
      detail: null,
      error: 'Database configuration (DATABASE_URL) is missing.',
    };
  }

  try {
    const [oppRows] = await pool.query<OpportunityRow[]>(
      `SELECT
        id,
        title,
        type,
        deadline,
        source_url,
        status,
        is_team,
        team_min,
        team_max,
        created_by,
        confirmed_by,
        last_confirmed_at,
        created_at
      FROM opportunities
      WHERE id = ? AND status = 'published'
      LIMIT 1`,
      [id],
    );

    const oppRow = oppRows[0];
    if (!oppRow) {
      return { detail: null, error: null };
    }

    const opportunity = mapOpportunityRow(oppRow);

    const [reqRows] = await pool.query<RequirementRow[]>(
      `SELECT id, opportunity_id, type, value, original_text
       FROM requirements
       WHERE opportunity_id = ?`,
      [id],
    );

    const requirements = reqRows.map(mapRequirementRow);
    const evaluations = evaluateRequirements(profile, requirements);
    const overallStatus = summarizeEligibility(evaluations);

    const userId = profile?.id ?? null;
    const [docRows] = await pool.query<OpportunityDocumentRow[]>(
      `SELECT
        od.document_type_id,
        dt.name,
        dt.description,
        od.is_required,
        sd.is_ready
      FROM opportunity_documents od
      INNER JOIN document_types dt ON dt.id = od.document_type_id
      LEFT JOIN student_documents sd
        ON sd.document_type_id = od.document_type_id
        AND sd.user_id = ?
      WHERE od.opportunity_id = ?
      ORDER BY od.is_required DESC, dt.name ASC`,
      [userId ?? '', id],
    );

    const documents: RequiredDocumentItem[] = docRows.map((row) => ({
      document_type_id: Number(row.document_type_id),
      name: row.name,
      description: row.description,
      is_required: Boolean(row.is_required),
      is_ready:
        userId && row.is_ready !== null && row.is_ready !== undefined
          ? Boolean(row.is_ready)
          : null,
    }));

    let isSaved = false;
    if (userId) {
      const [savedRows] = await pool.query<SavedRow[]>(
        `SELECT id FROM saved_applications WHERE user_id = ? AND opportunity_id = ? LIMIT 1`,
        [userId, id],
      );
      isSaved = savedRows.length > 0;
    }

    return {
      detail: {
        opportunity,
        requirements,
        evaluations,
        overallStatus,
        documents,
        isSaved,
      },
      error: null,
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unable to load opportunity detail.';
    return {
      detail: null,
      error: `Unable to query opportunity detail from the database (${message}).`,
    };
  }
}

export function formatDateTime(value: Date | string | null): string {
  if (!value) {
    return 'Not yet confirmed';
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value);
  }
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatDateTimeFull(value: Date | string | null): string {
  if (!value) {
    return 'Not yet confirmed';
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value);
  }
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function getDeadlineCountdown(
  deadline: Date | string,
  nowMs: number,
): {
  label: string;
  isPast: boolean;
  isUrgent: boolean;
} {
  const date = deadline instanceof Date ? deadline : new Date(deadline);
  if (Number.isNaN(date.getTime())) {
    return { label: 'Invalid date', isPast: false, isUrgent: false };
  }
  const diffMs = date.getTime() - nowMs;
  const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

  if (diffMs < 0) {
    return { label: 'Closed', isPast: true, isUrgent: false };
  }
  if (diffDays === 0) {
    return { label: 'Due today', isPast: false, isUrgent: true };
  }
  if (diffDays === 1) {
    return { label: '1 day left', isPast: false, isUrgent: true };
  }
  if (diffDays <= 7) {
    return { label: `${diffDays} days left`, isPast: false, isUrgent: true };
  }
  return { label: `${diffDays} days left`, isPast: false, isUrgent: false };
}

export function formatSourceHost(sourceUrl: string): string {
  try {
    const parsed = new URL(sourceUrl);
    return parsed.hostname.replace(/^www\./, '');
  } catch {
    return sourceUrl;
  }
}

export function formatRequirementTypeLabel(type: RequirementType): string {
  switch (type) {
    case 'gpa':
      return 'GPA';
    case 'semester':
      return 'Semester';
    case 'faculty':
      return 'Faculty';
    case 'enrollment':
      return 'Enrollment';
    case 'income_bracket':
      return 'Income Bracket';
    case 'team_size':
      return 'Team Size';
    case 'free_text':
      return 'Additional Rule';
    default:
      return type;
  }
}

export function formatTeamLabel(
  isTeam: boolean,
  teamMin: number | null,
  teamMax: number | null,
): string {
  if (!isTeam) {
    return 'Individual';
  }
  if (teamMin !== null && teamMax !== null) {
    return teamMin === teamMax
      ? `Team (${teamMin} ${teamMin === 1 ? 'member' : 'members'})`
      : `Team (${teamMin}–${teamMax} members)`;
  }
  if (teamMin !== null) {
    return `Team (${teamMin}+ members)`;
  }
  if (teamMax !== null) {
    return `Team (up to ${teamMax} members)`;
  }
  return 'Team';
}
