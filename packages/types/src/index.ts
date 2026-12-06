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

export interface SupabaseConfigStatus {
  configured: boolean;
  missingVars: string[];
}
