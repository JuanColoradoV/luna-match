import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Appointment, MatchRequest, MatchResponse } from '../../../shared/types.ts';
import { api, ApiFailure } from '../api.ts';
import { messageOf } from '../hooks.ts';
import type { Lang } from '../i18n/index.ts';
import { initialIntake, type IntakeState } from './intake.ts';

export interface Matches {
  response: MatchResponse;
  request: MatchRequest;
}

/** A booking keeps its match (one per match) and the time zone it was made in. */
export type Booked = Appointment & { match_id: string; timezone: string };

interface PatientValue {
  intake: IntakeState;
  setIntake: (intake: IntakeState) => void;
  matches: Matches | null;
  loading: boolean;
  error: string | null;
  fieldErrors: Record<string, string>;
  runMatch: (request: MatchRequest) => void;
  bookings: Booked[];
  addBooking: (booking: Booked) => void;
  removeBooking: (confirmationId: string) => void;
  excludeClinician: (id: string, name: string) => void;
  /** Reading in Spanish suggests sessions in Spanish. Still visible and changeable in step 3. */
  onLanguage: (lang: Lang) => void;
}

const PatientContext = createContext<PatientValue | null>(null);

/** Lives above the routes so answers, results and bookings survive a visit to the check-in page. Nothing is stored. */
export function PatientProvider({ children }: { children: ReactNode }) {
  const [intake, setIntake] = useState(initialIntake);
  const [matches, setMatches] = useState<Matches | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [bookings, setBookings] = useState<Booked[]>([]);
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

  const addBooking = useCallback((booking: Booked) => setBookings((all) => [...all, booking]), []);

  const removeBooking = useCallback(
    (confirmationId: string) => setBookings((all) => all.filter((b) => b.confirmation_id !== confirmationId)),
    [],
  );

  const excludeClinician = useCallback((id: string, name: string) => {
    setIntake((current) =>
      current.excluded.some((c) => c.id === id)
        ? current
        : { ...current, excluded: [...current.excluded, { id, name }] },
    );
  }, []);

  const suggested = useRef(false);
  const searched = matches !== null || loading;
  const onLanguage = useCallback(
    (lang: Lang) => {
      if (searched) return; // Never change an answer that already produced results.
      setIntake((current) => {
        if (lang === 'es' && current.language === 'english') {
          suggested.current = true;
          return { ...current, language: 'spanish' };
        }
        if (lang === 'en' && suggested.current && current.language === 'spanish') return { ...current, language: 'english' };
        return current;
      });
    },
    [searched],
  );

  const value = useMemo(
    () => ({
      intake,
      setIntake,
      matches,
      loading,
      error,
      fieldErrors,
      runMatch,
      bookings,
      addBooking,
      removeBooking,
      excludeClinician,
      onLanguage,
    }),
    [intake, matches, loading, error, fieldErrors, runMatch, bookings, addBooking, removeBooking, excludeClinician, onLanguage],
  );

  return <PatientContext.Provider value={value}>{children}</PatientContext.Provider>;
}

export function usePatient(): PatientValue {
  const value = useContext(PatientContext);
  if (!value) throw new Error('usePatient must be used inside PatientProvider');
  return value;
}
