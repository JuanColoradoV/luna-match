/** API contract shared by the server and the web app. */

export type AppointmentType = 'therapy' | 'medication';
export type Urgency = 'immediate' | 'flexible';
export type Gender = 'female' | 'male' | 'non_binary';
export type TimeSlot = 'morning' | 'afternoon' | 'evening' | 'weekend';

export interface MatchRequest {
  state: string;
  language: string;
  gender_preference?: Gender | null;
  insurance_provider: string; // INSURERS value, or 'self_pay'
  appointment_type: AppointmentType;
  /** Ignored by the engine when appointment_type is 'medication'. */
  clinical_needs: string[];
  preferred_time_slots: TimeSlot[];
  urgency_level: Urgency;
  /** Preferences the patient explicitly agreed to set aside. Nothing is relaxed without this. */
  allow_relaxing?: RelaxedPreference[];
  /** Clinicians the patient does not want to see again, for example after a safety report. */
  exclude_clinician_ids?: string[];
  /** Random per visit. Lets repeated searches in one visit count as a single exposure. */
  session_id?: string;
}

export interface Clinician {
  id: string;
  full_name: string;
  credentials: string;
  gender: Gender;
  bio: string;
  licensed_states: string[];
  languages: string[];
  insurance_accepted: string[];
  appointment_types: AppointmentType[];
  specialties: string[];
  certifications: string[]; // e.g. 'PMH-C'
  accepting_new_patients: boolean;
}

/** Operational data. Never sent to patient-facing endpoints. */
export interface ClinicianLoad {
  clinician_id: string;
  active_patients: number;
  capacity: number;
  /** Times shown in a top-3 position in the last 24 hours. */
  match_count: number;
}

export interface Slot {
  start: string; // ISO 8601 UTC
  duration_minutes: number;
}

export type RelaxedPreference = 'gender' | 'language';
export type ScheduleStatus = 'live' | 'unavailable';

/** Patient-safe: contains no weights, load, or factor breakdown. */
export interface MatchedClinician {
  rank: number;
  clinician_id: string;
  full_name: string;
  credentials: string;
  gender: Gender;
  bio: string;
  languages: string[];
  specialties: string[];
  score: number; // integer 0-100
  explanation: string;
  /** True when there is an opening within 72 hours. */
  available: boolean;
  in_network: boolean;
  /** False only when the patient listed needs and this clinician covers none of them. */
  covers_needs: boolean;
  /** Preferred times with an opening in the coming week. Empty when none, or when none were asked for. */
  matched_times: TimeSlot[];
  next_opening: string | null;
  openings: Slot[]; // up to 6 in time order: the next opening plus preferred windows first
  overlapping_attributes: string[]; // human-readable, e.g. 'Speaks Spanish'
}

/** Offered to the patient when nobody meets every preference. Applied only if they choose it. */
export interface RelaxationOption {
  relax: RelaxedPreference[];
  count: number; // eligible clinicians if chosen
}

export interface MatchResponse {
  match_id: string;
  timezone: string; // IANA zone of the patient's state
  results: MatchedClinician[];
  relaxed: RelaxedPreference[];
  /** Non-empty only when results are empty and relaxing a preference would help. */
  relaxation_options: RelaxationOption[];
  schedule_status: ScheduleStatus;
  /** Patient-friendly notes about fallbacks, network status, or outages. */
  notices: string[];
  /** True when nobody matched and a care navigator should follow up. */
  care_navigation: boolean;
}

export interface ExplainResponse {
  match_id: string;
  clinician_id: string | null;
  explanation: string;
}

export type Factor = 'availability' | 'insurance' | 'specialty' | 'load' | 'time_fit';
export type Weights = Record<Factor, number>;

export interface FactorScore {
  factor: Factor;
  raw: number; // 0-1
  weight: number; // effective weight after rules, all factors sum to 100
  points: number; // raw * weight
  detail: string;
}

export interface ScoredCandidate {
  clinician_id: string;
  full_name: string;
  rank: number;
  score: number;
  factors: FactorScore[];
  rules_applied: string[];
}

export interface FunnelStep {
  step: string;
  remaining: number;
}

export interface MatchAudit {
  match_id: string;
  created_at: string;
  engine_version: string;
  request: MatchRequest;
  weights: Weights; // effective
  funnel: FunnelStep[];
  relaxed: RelaxedPreference[];
  schedule_status: ScheduleStatus;
  candidates: ScoredCandidate[];
  duration_ms: number;
}

export interface MatchAuditSummary {
  match_id: string;
  created_at: string;
  state: string;
  appointment_type: AppointmentType;
  urgency_level: Urgency;
  candidate_count: number;
  top_clinician: string | null;
  top_score: number | null;
  relaxed: RelaxedPreference[];
}

/** Ops what-if. Read-only: writes no audit row and changes no load. */
export interface SimulateRequest {
  request: MatchRequest;
  weights: Weights;
  schedule_outage: boolean;
}
export interface SimulateResponse {
  baseline: ScoredCandidate[];
  simulated: ScoredCandidate[];
  effective_weights: Weights;
  schedule_status: ScheduleStatus;
}

export interface OpsConfig {
  engine_version: string;
  weights: Weights;
  rules: { id: string; description: string }[];
}

export interface ClinicianLoadRow extends ClinicianLoad {
  full_name: string;
  utilization: number; // 0-1
}

export interface AppointmentRequest {
  match_id: string;
  clinician_id: string;
  slot_start: string;
}
export interface Appointment {
  confirmation_id: string;
  clinician_id: string;
  clinician_name: string;
  slot_start: string;
  duration_minutes: number;
}

export type SwitchReason = 'fit' | 'communication' | 'scheduling' | 'approach' | 'felt_unsafe';
export interface SessionFeedback {
  rating: 1 | 2 | 3 | 4 | 5;
  reason?: SwitchReason;
}
export interface SwitchRequest {
  clinician_id: string;
  /** One entry per completed session, oldest first. */
  feedback: SessionFeedback[];
}
export type SwitchDecision =
  | 'feedback_required'
  | 'try_second_session'
  | 'continue'
  | 'approved'
  | 'care_navigation';
export interface SwitchResponse {
  decision: SwitchDecision;
  message: string;
  /** A person should follow up. The prototype logs this; it notifies nobody. */
  needs_care_navigation: boolean;
}

export interface ApiError {
  error: string;
  message: string;
  fields?: Record<string, string>;
}
