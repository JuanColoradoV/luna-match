import type {
  Appointment,
  AppointmentRequest,
  Clinician,
  ClinicianLoadRow,
  ExplainResponse,
  MatchAudit,
  MatchAuditSummary,
  MatchRequest,
  MatchResponse,
  OpsConfig,
  SimulateRequest,
  SimulateResponse,
  Slot,
  SwitchRequest,
  SwitchResponse,
} from '../../shared/types.ts';

/** Random per page visit and kept in memory only, so repeated searches count as one exposure. */
const SESSION_ID = crypto.randomUUID();

export class ApiFailure extends Error {
  readonly status: number;
  readonly fields: Record<string, string>;
  /** The server's `error` code, e.g. 'slot_unavailable'. */
  readonly code: string;

  constructor(status: number, message: string, fields: Record<string, string> = {}, code = '') {
    super(message);
    this.code = code;
    this.name = 'ApiFailure';
    this.status = status;
    this.fields = fields;
  }
}

const UNREACHABLE = 'We could not reach the server. Check your connection and try again.';
const SERVER_FAULT = 'Something went wrong on our end. Please try again.';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

function toFailure(status: number, body: unknown): ApiFailure {
  if (!isRecord(body)) return new ApiFailure(status, SERVER_FAULT);
  const message = typeof body.message === 'string' && status < 500 ? body.message : SERVER_FAULT;
  const fields: Record<string, string> = {};
  if (isRecord(body.fields)) {
    for (const [key, value] of Object.entries(body.fields)) {
      if (typeof value === 'string') fields[key] = value;
    }
  }
  return new ApiFailure(status, message, fields, typeof body.error === 'string' ? body.error : '');
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, init);
  } catch (error) {
    if (init.signal?.aborted) throw error;
    throw new ApiFailure(0, UNREACHABLE);
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) throw toFailure(response.status, body);
  if (body === null) throw new ApiFailure(response.status, SERVER_FAULT);
  return body as T;
}

const post = <T>(path: string, payload: unknown, signal?: AbortSignal) =>
  request<T>(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });

const get = <T>(path: string, signal?: AbortSignal) => request<T>(path, { signal });
const id = encodeURIComponent;

export const api = {
  match: (payload: MatchRequest, signal?: AbortSignal) =>
    post<MatchResponse>('/match', { ...payload, session_id: SESSION_ID }, signal),
  clinicians: (signal?: AbortSignal) => get<{ clinicians: Clinician[] }>('/clinicians', signal),
  slots: (clinicianId: string, signal?: AbortSignal) =>
    get<{ slots: Slot[] }>(`/clinicians/${id(clinicianId)}/slots`, signal),
  book: (payload: AppointmentRequest) => post<Appointment>('/appointments', payload),
  cancel: (confirmationId: string) =>
    request<{ cancelled: boolean }>(`/appointments/${id(confirmationId)}`, { method: 'DELETE' }),
  switchCheck: (payload: SwitchRequest) => post<SwitchResponse>('/switch', payload),
  opsConfig: (signal?: AbortSignal) => get<OpsConfig>('/ops/config', signal),
  opsMatches: (signal?: AbortSignal) => get<unknown>('/ops/matches', signal).then(toSummaries),
  opsMatch: (matchId: string, signal?: AbortSignal) => get<MatchAudit>(`/ops/matches/${id(matchId)}`, signal),
  explain: (matchId: string, signal?: AbortSignal) =>
    get<ExplainResponse>(`/match/explain?match_id=${id(matchId)}`, signal),
  opsLoad: (signal?: AbortSignal) => get<{ clinicians: ClinicianLoadRow[] }>('/ops/load', signal),
  simulate: (payload: SimulateRequest, signal?: AbortSignal) =>
    post<SimulateResponse>('/ops/simulate', payload, signal),
};

/** The contract does not fix the list envelope, so accept a bare array or `{ matches }`. */
function toSummaries(body: unknown): MatchAuditSummary[] {
  if (Array.isArray(body)) return body as MatchAuditSummary[];
  if (isRecord(body) && Array.isArray(body.matches)) return body.matches as MatchAuditSummary[];
  throw new ApiFailure(200, SERVER_FAULT);
}
