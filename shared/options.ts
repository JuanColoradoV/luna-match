import type { Gender, SwitchReason, TimeSlot } from './types.ts';

export interface Option<T extends string = string> { value: T; label: string }

/** States listed on LunaJoy's public insurance page, with their main time zone. */
export const STATES: (Option & { timezone: string })[] = [
  { value: 'AK', label: 'Alaska', timezone: 'America/Anchorage' },
  { value: 'DC', label: 'District of Columbia', timezone: 'America/New_York' },
  { value: 'FL', label: 'Florida', timezone: 'America/New_York' },
  { value: 'GA', label: 'Georgia', timezone: 'America/New_York' },
  { value: 'IL', label: 'Illinois', timezone: 'America/Chicago' },
  { value: 'MD', label: 'Maryland', timezone: 'America/New_York' },
  { value: 'NC', label: 'North Carolina', timezone: 'America/New_York' },
  { value: 'NJ', label: 'New Jersey', timezone: 'America/New_York' },
  { value: 'PA', label: 'Pennsylvania', timezone: 'America/New_York' },
  { value: 'TX', label: 'Texas', timezone: 'America/Chicago' },
  { value: 'VA', label: 'Virginia', timezone: 'America/New_York' },
];

export const LANGUAGES: Option[] = [
  { value: 'english', label: 'English' },
  { value: 'spanish', label: 'Spanish' },
  { value: 'portuguese', label: 'Portuguese' },
  { value: 'mandarin', label: 'Mandarin' },
  { value: 'hindi', label: 'Hindi' },
];

export const INSURERS: Option[] = [
  { value: 'aetna', label: 'Aetna' },
  { value: 'bcbs', label: 'Blue Cross Blue Shield' },
  { value: 'cigna', label: 'Cigna' },
  { value: 'humana', label: 'Humana' },
  { value: 'medicaid', label: 'Medicaid' },
  { value: 'medicare', label: 'Medicare' },
  { value: 'optum', label: 'Optum' },
  { value: 'unitedhealthcare', label: 'UnitedHealthcare' },
];
export const SELF_PAY: Option = { value: 'self_pay', label: 'Paying without insurance' };

export const CLINICAL_NEEDS: Option[] = [
  { value: 'anxiety', label: 'Anxiety' },
  { value: 'depression', label: 'Depression' },
  { value: 'trauma', label: 'Trauma' },
  { value: 'perinatal', label: 'Pregnancy and postpartum' },
  { value: 'infertility', label: 'Infertility' },
  { value: 'grief', label: 'Grief and loss' },
  { value: 'couples_therapy', label: 'Couples therapy' },
  { value: 'menopause', label: 'Menopause' },
  { value: 'ocd', label: 'OCD' },
  { value: 'adhd', label: 'ADHD' },
  { value: 'burnout', label: 'Burnout' },
];

export const GENDERS: Option<Gender>[] = [
  { value: 'female', label: 'Woman' },
  { value: 'male', label: 'Man' },
  { value: 'non_binary', label: 'Non-binary' },
];

/** Hours are local to the patient. Weekend means any hour on Saturday or Sunday. */
export const TIME_SLOTS: (Option<TimeSlot> & { hint: string })[] = [
  { value: 'morning', label: 'Mornings', hint: 'Before noon' },
  { value: 'afternoon', label: 'Afternoons', hint: 'Noon to 5 pm' },
  { value: 'evening', label: 'Evenings', hint: 'After 5 pm' },
  { value: 'weekend', label: 'Weekends', hint: 'Any time' },
];

export const SWITCH_REASONS: Option<SwitchReason>[] = [
  { value: 'fit', label: 'We did not click' },
  { value: 'communication', label: 'I did not feel heard' },
  { value: 'approach', label: 'Their approach is not for me' },
  { value: 'scheduling', label: 'Scheduling is difficult' },
  { value: 'felt_unsafe', label: 'I felt unsafe or disrespected' },
];

export const labelOf = (options: Option[], value: string): string =>
  options.find((o) => o.value === value)?.label ?? value;
