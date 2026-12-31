import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Appointment, MatchRequest, MatchResponse } from '../../../shared/types.ts';
import { api, ApiFailure } from '../api.ts';
import { messageOf } from '../hooks.ts';
import { initialIntake, type IntakeState } from './intake.ts';

export interface Matches {
  response: MatchResponse;
  request: MatchRequest;
}

/** The server allows one appointment per match, so each booking remembers which match it came from. */
export type Booked = Appointment & { match_id: string };

interface PatientValue {
  intake: IntakeState;
  setIntake: (intake: IntakeState) => void;
  matches: Matches | null;
  loading: boolean;
  error: string | null;
  fieldErrors: Record<string, string>;
  runMatch: (request: MatchRequest) => void;
  bookings: Record<string, Booked>;
  addBooking: (matchId: string, appointment: Appointment) => void;
}

const PatientContext = createContext<PatientValue | null>(null);

/** Lives above the routes so answers, results and bookings survive a visit to the check-in page. Nothing is stored. */
export function PatientProvider({ children }: { children: ReactNode }) {
  const [intake, setIntake] = useState(initialIntake);
  const [matches, setMatches] = useState<Matches | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [bookings, setBookings] = useState<Record<string, Booked>>({});
  const inFlight = useRef<AbortController | null>(null);

  const runMatch = useCallback((request: MatchRequest) => {
    inFlight.current?.abort();
    const controller = new AbortController();
    inFlight.current = controller;
    setLoading(true);
    setError(null);
    setFieldErrors({});
    api.match(request, controller.signal).then(
      (response) => {
        if (controller.signal.aborted) return;
        setMatches({ response, request });
        setLoading(false);
      },
      (failure: unknown) => {
        if (controller.signal.aborted) return;
        setError(messageOf(failure));
        if (failure instanceof ApiFailure) setFieldErrors(failure.fields);
        setLoading(false);
      },
    );
  }, []);

  useEffect(() => () => inFlight.current?.abort(), []);

  const addBooking = useCallback((matchId: string, appointment: Appointment) => {
    setBookings((all) => ({ ...all, [appointment.clinician_id]: { ...appointment, match_id: matchId } }));
  }, []);

  const value = useMemo(
    () => ({ intake, setIntake, matches, loading, error, fieldErrors, runMatch, bookings, addBooking }),
    [intake, matches, loading, error, fieldErrors, runMatch, bookings, addBooking],
  );

  return <PatientContext.Provider value={value}>{children}</PatientContext.Provider>;
}

export function usePatient(): PatientValue {
  const value = useContext(PatientContext);
  if (!value) throw new Error('usePatient must be used inside PatientProvider');
  return value;
}
