import type { MatchRequest } from '../../../shared/types.ts';

export const EXAMPLES: { id: string; label: string; request: MatchRequest }[] = [
  {
    id: 'postpartum',
    label: 'Postpartum therapy in Texas, urgent',
    request: {
      state: 'TX',
      language: 'english',
      gender_preference: null,
      insurance_provider: 'aetna',
      appointment_type: 'therapy',
      clinical_needs: ['perinatal', 'anxiety'],
      preferred_time_slots: ['evening'],
      urgency_level: 'immediate',
    },
  },
  {
    id: 'spanish',
    label: 'Spanish-speaking therapy in Florida',
    request: {
      state: 'FL',
      language: 'spanish',
      gender_preference: 'female',
      insurance_provider: 'medicaid',
      appointment_type: 'therapy',
      clinical_needs: ['depression'],
      preferred_time_slots: ['morning'],
      urgency_level: 'flexible',
    },
  },
  {
    id: 'medication',
    label: 'Medication support in New Jersey, self-pay',
    request: {
      state: 'NJ',
      language: 'english',
      gender_preference: null,
      insurance_provider: 'self_pay',
      appointment_type: 'medication',
      clinical_needs: [],
      preferred_time_slots: ['weekend'],
      urgency_level: 'immediate',
    },
  },
  {
    id: 'alaska',
    label: 'Alaska, Mandarin and a man, patient agreed to widen',
    request: {
      state: 'AK',
      language: 'mandarin',
      gender_preference: 'male',
      insurance_provider: 'cigna',
      appointment_type: 'therapy',
      clinical_needs: ['trauma'],
      preferred_time_slots: [],
      urgency_level: 'flexible',
      allow_relaxing: ['gender', 'language'],
    },
  },
];
