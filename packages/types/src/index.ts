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
  | "solid"
  | "water";

export type FeedingUnit = "ml" | "g" | "oz" | "portions";

export type FeedingAcceptance = "good" | "partial" | "refused";

export type BreastSide = "left" | "right" | "both";

export type DiaperKind = "wet" | "dirty" | "both" | "dry_change";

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

export const SLEEP_TYPE_LABELS_PT_BR: Record<SleepType, string> = {
  nap: "Soneca",
  night: "Sono noturno",
};

export interface ProfileRecord {
  id: string;
  full_name: string;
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
  avatar_storage_path: string | null;
  notes: string | null;
  archived_at: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface MemberBabyAccessRecord {
  family_member_id: string;
  baby_id: string;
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
  expires_at: string;
  created_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
}

export interface InvitationPreview {
  invitation_id: string;
  family_name: string;
  role: FamilyRole;
  invited_email_masked: string;
  expires_at: string;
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

export interface SupabaseConfigStatus {
  configured: boolean;
  missingVars: string[];
}
