export type FamilyRole = "admin" | "caregiver" | "viewer";

export type MemberStatus = "active" | "revoked";

export type InvitationStatus = "pending" | "accepted" | "revoked" | "expired";

export type EventType =
  | "sleep"
  | "feeding"
  | "diaper"
  | "bath"
  | "medication"
  | "activity"
  | "health_note";

export type EventStatus = "active" | "deleted";

export type SleepType = "nap" | "night";

export type FeedingType =
  | "breastfeeding"
  | "bottle_formula"
  | "bottle_breast_milk"
  | "baby_food"
  | "fruit"
  | "solid"
  | "water"
  | "other";

export type FeedingUnit = "ml" | "g" | "oz" | "portions";

export type FeedingAcceptance = "good" | "partial" | "refused";

export type BreastSide = "left" | "right" | "both";

export type DiaperKind = "wet" | "dirty" | "both" | "dry_change";

export type BabySex = "female" | "male" | "other" | "unspecified";

export type BabyMood =
  | "tranquilo"
  | "alegre"
  | "sonolento"
  | "agitado"
  | "choroso"
  | "outro";

export interface FamilyPermissions {
  canCreateEvents: boolean;
  canEditOwnEvents: boolean;
  canEditAnyEvent: boolean;
  canUploadPhotos: boolean;
  canViewHealthNotes: boolean;
  canManageBabies: boolean;
}

export const DEFAULT_ROLE_PERMISSIONS: Record<FamilyRole, FamilyPermissions> = {
  admin: {
    canCreateEvents: true,
    canEditOwnEvents: true,
    canEditAnyEvent: true,
    canUploadPhotos: true,
    canViewHealthNotes: true,
    canManageBabies: true,
  },
  caregiver: {
    canCreateEvents: true,
    canEditOwnEvents: true,
    canEditAnyEvent: false,
    canUploadPhotos: true,
    canViewHealthNotes: true,
    canManageBabies: false,
  },
  viewer: {
    canCreateEvents: false,
    canEditOwnEvents: false,
    canEditAnyEvent: false,
    canUploadPhotos: false,
    canViewHealthNotes: false,
    canManageBabies: false,
  },
};

export const FAMILY_ROLE_LABELS_PT_BR: Record<FamilyRole, string> = {
  admin: "Pai/Mãe Administrador",
  caregiver: "Babá / Cuidador(a)",
  viewer: "Outro Responsável",
};

export const RELATIONSHIP_OPTIONS_PT_BR = [
  "Mãe",
  "Pai",
  "Babá",
  "Avó",
  "Avô",
  "Outro responsável",
] as const;

export const EVENT_TYPE_LABELS_PT_BR: Record<EventType, string> = {
  sleep: "Sono",
  feeding: "Alimentação",
  diaper: "Fralda",
  bath: "Banho",
  medication: "Medicamento",
  activity: "Atividade",
  health_note: "Saúde / Obs.",
};

export const SLEEP_TYPE_LABELS_PT_BR: Record<SleepType, string> = {
  nap: "Soneca",
  night: "Sono noturno",
};

export const FEEDING_TYPE_LABELS_PT_BR: Record<FeedingType, string> = {
  breastfeeding: "Leite materno (peito)",
  bottle_breast_milk: "Mamadeira (leite materno)",
  bottle_formula: "Fórmula infantil",
  baby_food: "Papinha",
  fruit: "Frutas",
  solid: "Alimentação sólida",
  water: "Água",
  other: "Outros",
};

export const FEEDING_UNIT_LABELS_PT_BR: Record<FeedingUnit, string> = {
  ml: "ml",
  g: "g",
  oz: "oz",
  portions: "porções",
};

export const FEEDING_ACCEPTANCE_LABELS_PT_BR: Record<FeedingAcceptance, string> = {
  good: "Boa",
  partial: "Parcial",
  refused: "Recusou",
};

export const BREAST_SIDE_LABELS_PT_BR: Record<BreastSide, string> = {
  left: "Lado esquerdo",
  right: "Lado direito",
  both: "Ambos os lados",
};

export const DIAPER_KIND_LABELS_PT_BR: Record<DiaperKind, string> = {
  wet: "Apenas xixi",
  dirty: "Apenas cocô",
  both: "Xixi e cocô",
  dry_change: "Troca sem ocorrência",
};

export const STOOL_CONSISTENCY_OPTIONS_PT_BR = [
  { value: "normal", label: "Normal" },
  { value: "liquida", label: "Líquida" },
  { value: "endurecida", label: "Endurecida" },
  { value: "outras", label: "Outras" },
] as const;

export const BATH_SUBTYPE_OPTIONS_PT_BR = [
  { value: "banheira", label: "Banheira" },
  { value: "chuveiro", label: "Chuveiro" },
  { value: "ofuro", label: "Ofurô / relaxante" },
  { value: "outro", label: "Outro" },
] as const;

export const ACTIVITY_SUBTYPE_OPTIONS_PT_BR = [
  { value: "brincadeira", label: "Brincadeiras" },
  { value: "passeio", label: "Passeio" },
  { value: "leitura", label: "Leitura" },
  { value: "educativa", label: "Atividade educativa" },
  { value: "ar_livre", label: "Tempo ao ar livre" },
  { value: "visita", label: "Visitas" },
  { value: "outros", label: "Outros" },
] as const;

export const BABY_MOOD_LABELS_PT_BR: Record<BabyMood, string> = {
  tranquilo: "Tranquilo(a)",
  alegre: "Alegre",
  sonolento: "Sonolento(a)",
  agitado: "Agitado(a)",
  choroso: "Choroso(a)",
  outro: "Outro",
};

export const BABY_SEX_LABELS_PT_BR: Record<BabySex, string> = {
  female: "Feminino",
  male: "Masculino",
  other: "Outro",
  unspecified: "Prefiro não informar",
};

export interface ProfileRecord {
  id: string;
  full_name: string;
  phone?: string | null;
  preferred_timezone: string;
  created_at: string;
  updated_at: string;
}

export interface FamilyRecord {
  id: string;
  name: string;
  default_timezone: string;
  created_by: string;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface BabyRecord {
  id: string;
  family_id: string;
  name: string;
  nickname: string | null;
  birth_date: string | null;
  sex?: BabySex | null;
  who_reference_sex?: WhoReferenceSex | null;
  preferred_vaccine_schedule?: VaccineScheduleSource | null;
  birth_details?: BabyBirthDetailsRecord | null;
  allergies?: string | null;
  health_notes?: string | null;
  avatar_storage_path: string | null;
  avatar_signed_url?: string | null;
  notes: string | null;
  archived_at: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface EventPhotoView {
  id: string;
  event_id: string;
  storage_path: string;
  signed_url: string | null;
  mime_type: string;
  size_bytes: number;
  uploaded_by: string;
  created_at: string;
}

export interface MemberBabyAccessRecord {
  family_member_id: string;
  baby_id: string;
}

export interface SleepDetailView {
  started_at: string;
  ended_at: string | null;
  sleep_type: SleepType;
  location: string | null;
  duration_seconds: number | null;
}

export interface FeedingDetailView {
  feeding_type: FeedingType;
  amount: number | null;
  unit: FeedingUnit | null;
  breast_side: BreastSide | null;
  left_duration_sec: number | null;
  right_duration_sec: number | null;
  acceptance: FeedingAcceptance | null;
  food_description: string | null;
}

export interface DiaperDetailView {
  diaper_kind: DiaperKind;
  consistency: string | null;
  color: string | null;
  rash_observed: boolean;
}

export interface MedicationDetailView {
  medication_name: string;
  dose_value: number | null;
  dose_unit: string | null;
  scheduled_at: string | null;
  administered_at: string | null;
  guidance_note: string | null;
}

export interface HealthNoteDetailView {
  temperature_celsius: number | null;
  symptoms: string[];
  mood: BabyMood | null;
}

export interface EventRevisionRecord {
  id: string;
  event_id: string;
  family_id: string;
  baby_id: string;
  revision_number: number;
  edited_by: string;
  editor_name?: string | null;
  editor_relationship?: string | null;
  edited_at: string;
  changed_fields: string[];
  before_snapshot: Record<string, unknown>;
  after_snapshot: Record<string, unknown>;
}

export interface TimelineEventRecord {
  id: string;
  family_id: string;
  baby_id: string;
  event_type: EventType;
  occurred_at: string;
  ended_at: string | null;
  created_at: string;
  created_by: string;
  updated_at?: string;
  updated_by?: string | null;
  author_name: string;
  author_relationship: string | null;
  editor_name?: string | null;
  editor_relationship?: string | null;
  subtype: string | null;
  notes: string | null;
  sleep?: SleepDetailView | null;
  feeding?: FeedingDetailView | null;
  diaper?: DiaperDetailView | null;
  medication?: MedicationDetailView | null;
  health?: HealthNoteDetailView | null;
  photos?: EventPhotoView[];
  revisions?: EventRevisionRecord[];
}

export interface SleepEventRecord {
  id: string;
  family_id: string;
  baby_id: string;
  occurred_at: string;
  ended_at: string | null;
  created_at: string;
  created_by: string;
  author_name: string;
  notes: string | null;
  sleep_type: SleepType;
  location: string | null;
  duration_seconds: number | null;
}

export interface FamilyMemberRecord {
  id: string;
  family_id: string;
  user_id: string;
  role: FamilyRole;
  relationship_label?: string | null;
  status: MemberStatus;
  all_babies_access: boolean;
  permissions: FamilyPermissions;
  joined_at: string;
  revoked_at: string | null;
  profile?: Pick<ProfileRecord, "id" | "full_name">;
}

export interface FamilyInvitationRecord {
  id: string;
  family_id: string;
  invited_email: string;
  role: FamilyRole;
  all_babies_access: boolean;
  permissions: FamilyPermissions;
  status: InvitationStatus;
  expires_at: string | null;
  created_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
}

export interface InvitationPreview {
  invitation_id: string;
  family_name: string;
  role: FamilyRole;
  invited_email_masked: string;
  expires_at: string | null;
  status: InvitationStatus;
  is_expired: boolean;
}

export interface AuditLogRecord {
  id: string;
  family_id: string;
  actor_user_id: string | null;
  entity_type: string;
  entity_id: string;
  action: string;
  changed_fields: string[];
  created_at: string;
}

export const DEFAULT_ENABLED_NOTIFICATION_CATEGORIES: EventType[] = [
  "sleep",
  "feeding",
  "diaper",
  "bath",
  "medication",
  "activity",
  "health_note",
];

export interface NotificationRecord {
  id: string;
  family_id: string;
  recipient_user_id: string;
  event_id: string | null;
  title: string;
  body: string;
  read_at: string | null;
  created_at: string;
}

export interface NotificationPreferencesRecord {
  id?: string;
  family_id: string;
  user_id: string;
  enabled_categories: EventType[];
  daily_summary_enabled: boolean;
  daily_summary_hour: number;
  hide_sensitive_preview: boolean;
  quiet_hours_enabled: boolean;
  quiet_start_hour: number;
  quiet_end_hour: number;
}

export interface SupabaseConfigStatus {
  configured: boolean;
  missingVars: string[];
}

export type AppointmentStatus = "scheduled" | "completed" | "canceled";

export const APPOINTMENT_STATUS_LABELS_PT_BR: Record<AppointmentStatus, string> = {
  scheduled: "Agendada",
  completed: "Concluída",
  canceled: "Cancelada",
};

export type WhoReferenceSex = "female" | "male";

export const WHO_REFERENCE_SEX_LABELS_PT_BR: Record<WhoReferenceSex, string> = {
  female: "Menina",
  male: "Menino",
};

export const BRAZILIAN_UFS = [
  "AC",
  "AL",
  "AP",
  "AM",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MT",
  "MS",
  "MG",
  "PA",
  "PB",
  "PR",
  "PE",
  "PI",
  "RJ",
  "RN",
  "RS",
  "RO",
  "RR",
  "SC",
  "SP",
  "SE",
  "TO",
] as const;

export type BrazilianUf = (typeof BRAZILIAN_UFS)[number];

export type DeliveryType =
  | "vaginal_spontaneous"
  | "vaginal_forceps"
  | "vaginal_vacuum"
  | "cesarean"
  | "other"
  | "not_informed";

export const DELIVERY_TYPE_LABELS_PT_BR: Record<DeliveryType, string> = {
  vaginal_spontaneous: "Vaginal espontâneo",
  vaginal_forceps: "Vaginal instrumental por fórceps",
  vaginal_vacuum: "Vaginal instrumental por vácuo-extrator",
  cesarean: "Cesárea",
  other: "Outro",
  not_informed: "Não informado",
};

export type HeightMeasurementMethod = "recumbent_length" | "standing_height";

export const HEIGHT_MEASUREMENT_METHOD_LABELS_PT_BR: Record<
  HeightMeasurementMethod,
  string
> = {
  recumbent_length: "Comprimento deitado",
  standing_height: "Altura em pé",
};

export interface DoctorRecord {
  id: string;
  family_id: string;
  full_name: string;
  crm_number: string | null;
  crm_state: BrazilianUf | null;
  phone: string | null;
  email: string | null;
  specialty: string | null;
  clinic_name: string | null;
  notes: string | null;
  is_active: boolean;
  archived_at: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface BabyBirthDetailsRecord {
  baby_id: string;
  family_id: string;
  birth_time: string | null;
  apgar_1_min: number | null;
  apgar_5_min: number | null;
  birth_weight_grams: number | null;
  birth_length_cm: number | null;
  birth_head_circumference_cm: number | null;
  delivery_type: DeliveryType | null;
  hospital_discharge_date: string | null;
  discharge_weight_grams: number | null;
  is_premature: boolean | null;
  gestational_age_weeks: number | null;
  gestational_age_days: number | null;
  notes: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface BabyAppointmentRecord {
  id: string;
  family_id: string;
  baby_id: string;
  doctor_id?: string | null;
  doctor?: Pick<
    DoctorRecord,
    | "id"
    | "full_name"
    | "crm_number"
    | "crm_state"
    | "specialty"
    | "clinic_name"
    | "is_active"
  > | null;
  title: string;
  scheduled_at: string;
  location: string | null;
  professional_name: string | null;
  status: AppointmentStatus;
  reminder_enabled: boolean;
  notes: string | null;
  created_by: string;
  author_name: string;
  updated_by?: string | null;
  editor_name?: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export type VaccineScheduleSource = "pni" | "sbim";

export const VACCINE_SCHEDULE_LABELS_PT_BR: Record<VaccineScheduleSource, string> = {
  pni: "PNI — Ministério da Saúde",
  sbim: "SBIm",
};

export type VaccineDoseCode =
  | "unique"
  | "dose_0"
  | "dose_1"
  | "dose_2"
  | "dose_3"
  | "booster_1"
  | "booster_2"
  | "annual"
  | "additional_other";

export const VACCINE_DOSE_LABELS_PT_BR: Record<VaccineDoseCode, string> = {
  unique: "Dose única",
  dose_0: "Dose zero (extra)",
  dose_1: "1ª dose",
  dose_2: "2ª dose",
  dose_3: "3ª dose",
  booster_1: "1º reforço",
  booster_2: "2º reforço",
  annual: "Dose anual",
  additional_other: "Dose adicional / outra",
};

export type VaccineLocationType =
  | "ubs"
  | "private_clinic"
  | "hospital"
  | "campaign"
  | "other";

export const VACCINE_LOCATION_TYPE_LABELS_PT_BR: Record<
  VaccineLocationType,
  string
> = {
  ubs: "UBS / Posto de saúde (SUS)",
  private_clinic: "Clínica privada",
  hospital: "Hospital / Maternidade",
  campaign: "Campanha de vacinação",
  other: "Outro local",
};

export type VaccineRecordOrigin =
  | "physical_card"
  | "official_document"
  | "family_report"
  | "manual_family"
  | "other";

export const VACCINE_RECORD_ORIGIN_LABELS_PT_BR: Record<
  VaccineRecordOrigin,
  string
> = {
  physical_card: "Carteirinha física",
  official_document: "Documento / comprovante oficial",
  family_report: "Relato do responsável",
  manual_family: "Registro no dia da aplicação",
  other: "Outra origem",
};

export type VaccineVerificationStatus =
  | "family_reported"
  | "receipt_attached"
  | "professional_verified";

export const VACCINE_VERIFICATION_LABELS_PT_BR: Record<
  VaccineVerificationStatus,
  string
> = {
  family_reported: "Informado pela família",
  receipt_attached: "Comprovante anexado",
  professional_verified: "Conferido por profissional",
};

export type VaccineAttachmentKind =
  | "receipt"
  | "card_photo"
  | "label"
  | "declaration"
  | "other";

export interface BabyVaccineAttachmentRecord {
  id: string;
  family_id: string;
  baby_id: string;
  vaccine_id: string;
  storage_path: string;
  signed_url?: string | null;
  mime_type: string;
  size_bytes: number;
  attachment_kind: VaccineAttachmentKind;
  caption: string | null;
  uploaded_by: string;
  created_at: string;
}

export interface VaccinationReminderPreferencesRecord {
  id?: string;
  family_id: string;
  baby_id: string;
  user_id: string;
  notify_before_window: boolean;
  days_before_window: number;
  notify_on_window_start: boolean;
  notify_overdue_review: boolean;
  periodic_summary_enabled: boolean;
}

export interface BabyVaccineRecord {
  id: string;
  family_id: string;
  baby_id: string;
  vaccine_name: string;
  vaccine_code?: string | null;
  dose_code?: VaccineDoseCode | null;
  schedule_source?: VaccineScheduleSource | "other" | null;
  schedule_version?: string | null;
  administered_on: string;
  administered_time?: string | null;
  dose_label: string | null;
  manufacturer?: string | null;
  location_type?: VaccineLocationType | null;
  clinic_or_location: string | null;
  lot_number: string | null;
  doctor_id?: string | null;
  doctor_label?: string | null;
  professional_name?: string | null;
  administration_route?: string | null;
  anatomical_site?: string | null;
  adverse_reaction_notes?: string | null;
  record_origin?: VaccineRecordOrigin;
  is_historical_entry?: boolean;
  verification_status?: VaccineVerificationStatus;
  needs_review?: boolean;
  review_reason?: string | null;
  receipt_storage_path: string | null;
  receipt_signed_url?: string | null;
  attachments?: BabyVaccineAttachmentRecord[];
  notes: string | null;
  created_by: string;
  author_name: string;
  updated_by?: string | null;
  editor_name?: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface BabyGrowthMeasurementRecord {
  id: string;
  family_id: string;
  baby_id: string;
  measured_on: string;
  measured_time?: string | null;
  weight_kg: number | null;
  height_cm: number | null;
  height_measurement_method?: HeightMeasurementMethod | null;
  head_circumference_cm: number | null;
  appointment_id?: string | null;
  appointment_title?: string | null;
  doctor_id?: string | null;
  doctor_label?: string | null;
  notes: string | null;
  created_by: string;
  author_name: string;
  updated_by?: string | null;
  editor_name?: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}
