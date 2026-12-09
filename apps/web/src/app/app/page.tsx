import { redirect } from "next/navigation";
import {
  DEFAULT_ROLE_PERMISSIONS,
  type AppointmentStatus,
  type AuditLogRecord,
  type BabyAppointmentRecord,
  type BabyBirthDetailsRecord,
  type BabyGrowthMeasurementRecord,
  type BabyRecord,
  type BabyVaccineAttachmentRecord,
  type BabyVaccineRecord,
  type DiaperDetailView,
  type DoctorRecord,
  type EventPhotoView,
  type EventRevisionRecord,
  type EventType,
  type FamilyInvitationRecord,
  type FamilyMemberRecord,
  type FamilyPermissions,
  type FamilyRecord,
  type FamilyRole,
  type FeedingDetailView,
  type HealthNoteDetailView,
  type HeightMeasurementMethod,
  type MedicationDetailView,
  type MemberBabyAccessRecord,
  type NotificationPreferencesRecord,
  type NotificationRecord,
  type ProfileRecord,
  type SleepDetailView,
  type TimelineEventRecord,
  type VaccinationReminderPreferencesRecord,
  type VaccineAttachmentKind,
  type VaccineDoseCode,
  type VaccineLocationType,
  type VaccineRecordOrigin,
  type VaccineScheduleSource,
  type VaccineVerificationStatus,
} from "@babycare/types";
import { DEFAULT_FAMILY_TIMEZONE } from "@babycare/validation";
import {
  FamilyWorkspace,
  type UserFamilyMembership,
} from "@/components/FamilyWorkspace";
import {
  PRIVATE_MEDIA_BUCKET,
  SIGNED_URL_TTL_SECONDS,
} from "@/lib/imagePrep";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

interface AppPageProps {
  searchParams: Promise<{ familia?: string; bebe?: string }>;
}

interface RawEventPhotoRow {
  id: string;
  event_id: string;
  storage_path: string;
  mime_type: string;
  size_bytes: number;
  uploaded_by: string;
  created_at: string;
  deleted_at: string | null;
}

function firstOrNull<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

export default async function AppPage({ searchParams }: AppPageProps) {
  const params = await searchParams;
  const supabase = await createServerSupabaseClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/entrar?next=/app");
  }

  const { data: profileData } = await supabase
    .from("profiles")
    .select("id, full_name, phone, preferred_timezone, created_at, updated_at")
    .eq("id", user.id)
    .maybeSingle();

  const profile: ProfileRecord = (profileData as ProfileRecord | null) ?? {
    id: user.id,
    full_name: String(user.user_metadata?.full_name ?? ""),
    phone: null,
    preferred_timezone: DEFAULT_FAMILY_TIMEZONE,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const { data: memberRows } = await supabase
    .from("family_members")
    .select(
      "family_id, role, relationship_label, permissions, all_babies_access, families(id, name, default_timezone, created_by, archived_at, created_at, updated_at)",
    )
    .eq("user_id", user.id)
    .eq("status", "active")
    .order("joined_at", { ascending: true });

  const memberships: UserFamilyMembership[] = (memberRows ?? [])
    .map((row) => {
      const famRaw = firstOrNull(row.families);
      if (!famRaw) return null;
      const role = row.role as FamilyRole;
      const perms = {
        ...DEFAULT_ROLE_PERMISSIONS[role],
        ...((row.permissions as Partial<FamilyPermissions> | null) ?? {}),
      };
      return {
        family: famRaw as FamilyRecord,
        role,
        relationshipLabel: (row.relationship_label as string | null) ?? null,
        permissions: perms,
        allBabiesAccess: Boolean(row.all_babies_access),
      };
    })
    .filter((item): item is UserFamilyMembership => item !== null);

  const selectedMembership =
    memberships.find((m) => m.family.id === params.familia) ??
    memberships[0] ??
    null;

  let babies: BabyRecord[] = [];
  let selectedBabyId: string | null = null;
  let memberBabyAccess: MemberBabyAccessRecord[] = [];
  let timelineEvents: TimelineEventRecord[] = [];
  let doctors: DoctorRecord[] = [];
  let appointments: BabyAppointmentRecord[] = [];
  let vaccines: BabyVaccineRecord[] = [];
  let growthMeasurements: BabyGrowthMeasurementRecord[] = [];
  let members: FamilyMemberRecord[] = [];
  let invitations: FamilyInvitationRecord[] = [];
  let auditLogs: AuditLogRecord[] = [];
  let notifications: NotificationRecord[] = [];
  let notificationPreferences: NotificationPreferencesRecord | null = null;
  let vaccinationReminderPreferences: VaccinationReminderPreferencesRecord | null =
    null;

  if (selectedMembership) {
    const famId = selectedMembership.family.id;

    const [babiesRes, birthDetailsRes, doctorsRes, mbaRes, famMembersRes] =
      await Promise.all([
        supabase
          .from("babies")
          .select(
            "id, family_id, name, nickname, birth_date, sex, who_reference_sex, preferred_vaccine_schedule, allergies, health_notes, avatar_storage_path, notes, archived_at, created_by, created_at, updated_at",
          )
          .eq("family_id", famId)
          .order("created_at", { ascending: true }),
        supabase
          .from("baby_birth_details")
          .select(
            "baby_id, family_id, birth_time, apgar_1_min, apgar_5_min, birth_weight_grams, birth_length_cm, birth_head_circumference_cm, delivery_type, hospital_discharge_date, discharge_weight_grams, is_premature, gestational_age_weeks, gestational_age_days, notes, created_by, created_at, updated_at",
          )
          .eq("family_id", famId),
        supabase
          .from("doctors")
          .select(
            "id, family_id, full_name, crm_number, crm_state, phone, email, specialty, clinic_name, notes, is_active, archived_at, created_by, created_at, updated_at",
          )
          .eq("family_id", famId)
          .order("is_active", { ascending: false })
          .order("full_name", { ascending: true }),
        supabase
          .from("member_baby_access")
          .select("family_member_id, baby_id")
          .eq("family_id", famId),
        supabase
          .from("family_members")
          .select(
            "id, family_id, user_id, role, relationship_label, status, all_babies_access, permissions, joined_at, revoked_at, profile:profiles!family_members_user_id_fkey(id, full_name)",
          )
          .eq("family_id", famId)
          .order("joined_at", { ascending: true }),
      ]);

    const birthDetailsByBabyId = new Map<string, BabyBirthDetailsRecord>();
    for (const row of (birthDetailsRes.data as BabyBirthDetailsRecord[] | null) ??
      []) {
      birthDetailsByBabyId.set(row.baby_id, {
        ...row,
        birth_length_cm:
          row.birth_length_cm !== null && row.birth_length_cm !== undefined
            ? Number(row.birth_length_cm)
            : null,
        birth_head_circumference_cm:
          row.birth_head_circumference_cm !== null &&
          row.birth_head_circumference_cm !== undefined
            ? Number(row.birth_head_circumference_cm)
            : null,
      });
    }

    babies = ((babiesRes.data as BabyRecord[] | null) ?? []).map((b) => ({
      ...b,
      birth_details: birthDetailsByBabyId.get(b.id) ?? null,
    }));

    doctors = (doctorsRes.data as DoctorRecord[] | null) ?? [];
    const doctorById = new Map<string, DoctorRecord>();
    for (const doc of doctors) {
      doctorById.set(doc.id, doc);
    }

    memberBabyAccess =
      (mbaRes.data as MemberBabyAccessRecord[] | null) ?? [];

    const activeBabies = babies.filter((b) => !b.archived_at);
    const matchedBaby =
      activeBabies.find((b) => b.id === params.bebe) ?? activeBabies[0] ?? null;
    selectedBabyId = matchedBaby?.id ?? null;

    const relationshipByUserId = new Map<string, string | null>();
    const memberNameByUserId = new Map<string, string>();
    members = (famMembersRes.data ?? []).map((row) => {
      const prof = firstOrNull(row.profile);
      const role = row.role as FamilyRole;
      const rel = (row.relationship_label as string | null) ?? null;
      const uid = row.user_id as string;
      const fullName = String(prof?.full_name ?? "");
      relationshipByUserId.set(uid, rel);
      if (fullName) {
        memberNameByUserId.set(uid, fullName);
      }
      return {
        id: row.id as string,
        family_id: row.family_id as string,
        user_id: uid,
        role,
        relationship_label: rel,
        status: row.status as FamilyMemberRecord["status"],
        all_babies_access: Boolean(row.all_babies_access),
        permissions: {
          ...DEFAULT_ROLE_PERMISSIONS[role],
          ...((row.permissions as Partial<FamilyPermissions> | null) ?? {}),
        },
        joined_at: row.joined_at as string,
        revoked_at: (row.revoked_at as string | null) ?? null,
        profile: prof ? { id: prof.id as string, full_name: fullName } : undefined,
      };
    });

    const pathsToSign = new Set<string>();
    for (const baby of babies) {
      if (baby.avatar_storage_path) {
        pathsToSign.add(baby.avatar_storage_path);
      }
    }

    if (selectedBabyId) {
      const [
        eventsRes,
        revisionsRes,
        apptsRes,
        vaccinesRes,
        vaccineAttachmentsRes,
        vaccReminderPrefsRes,
        growthRes,
      ] = await Promise.all([
        supabase
          .from("baby_events")
          .select(
            "id, family_id, baby_id, event_type, occurred_at, ended_at, created_at, updated_at, created_by, updated_by, subtype, notes, author:profiles!baby_events_created_by_fkey(id, full_name), editor:profiles!baby_events_updated_by_fkey(id, full_name), sleep:sleep_sessions(started_at, ended_at, sleep_type, location, duration_seconds), feeding:feeding_details(feeding_type, amount, unit, breast_side, left_duration_sec, right_duration_sec, acceptance, food_description), diaper:diaper_details(diaper_kind, consistency, color, rash_observed), medication:medication_details(medication_name, dose_value, dose_unit, scheduled_at, administered_at, guidance_note), health:health_note_details(temperature_celsius, symptoms, mood), photos:event_photos(id, event_id, storage_path, mime_type, size_bytes, uploaded_by, created_at, deleted_at)",
          )
          .eq("family_id", famId)
          .eq("baby_id", selectedBabyId)
          .eq("status", "active")
          .order("occurred_at", { ascending: false })
          .limit(400),
        supabase
          .from("baby_event_revisions")
          .select(
            "id, event_id, family_id, baby_id, revision_number, edited_by, edited_at, changed_fields, before_snapshot, after_snapshot, editor:profiles!baby_event_revisions_edited_by_fkey(id, full_name)",
          )
          .eq("family_id", famId)
          .eq("baby_id", selectedBabyId)
          .order("revision_number", { ascending: false })
          .limit(500),
        supabase
          .from("baby_appointments")
          .select(
            "id, family_id, baby_id, doctor_id, title, scheduled_at, location, professional_name, status, reminder_enabled, notes, created_by, updated_by, deleted_at, created_at, updated_at, author:profiles!baby_appointments_created_by_fkey(id, full_name), editor:profiles!baby_appointments_updated_by_fkey(id, full_name)",
          )
          .eq("family_id", famId)
          .eq("baby_id", selectedBabyId)
          .is("deleted_at", null)
          .order("scheduled_at", { ascending: false })
          .limit(100),
        supabase
          .from("baby_vaccines")
          .select(
            "id, family_id, baby_id, vaccine_name, vaccine_code, dose_code, schedule_source, schedule_version, administered_on, administered_time, dose_label, manufacturer, location_type, clinic_or_location, lot_number, doctor_id, professional_name, administration_route, anatomical_site, adverse_reaction_notes, record_origin, is_historical_entry, verification_status, needs_review, review_reason, receipt_storage_path, notes, created_by, updated_by, deleted_at, created_at, updated_at, author:profiles!baby_vaccines_created_by_fkey(id, full_name), editor:profiles!baby_vaccines_updated_by_fkey(id, full_name)",
          )
          .eq("family_id", famId)
          .eq("baby_id", selectedBabyId)
          .is("deleted_at", null)
          .order("administered_on", { ascending: false })
          .limit(250),
        supabase
          .from("baby_vaccine_attachments")
          .select(
            "id, family_id, baby_id, vaccine_id, storage_path, mime_type, size_bytes, attachment_kind, caption, uploaded_by, created_at",
          )
          .eq("family_id", famId)
          .eq("baby_id", selectedBabyId)
          .is("deleted_at", null)
          .order("created_at", { ascending: false })
          .limit(500),
        supabase
          .from("vaccination_reminder_preferences")
          .select(
            "id, family_id, baby_id, user_id, notify_before_window, days_before_window, notify_on_window_start, notify_overdue_review, periodic_summary_enabled",
          )
          .eq("family_id", famId)
          .eq("baby_id", selectedBabyId)
          .eq("user_id", user.id)
          .maybeSingle(),
        supabase
          .from("baby_growth_measurements")
          .select(
            "id, family_id, baby_id, measured_on, measured_time, weight_kg, height_cm, height_measurement_method, head_circumference_cm, appointment_id, doctor_id, notes, created_by, updated_by, deleted_at, created_at, updated_at, author:profiles!baby_growth_measurements_created_by_fkey(id, full_name), editor:profiles!baby_growth_measurements_updated_by_fkey(id, full_name)",
          )
          .eq("family_id", famId)
          .eq("baby_id", selectedBabyId)
          .is("deleted_at", null)
          .order("measured_on", { ascending: false })
          .limit(100),
      ]);

      const revisionsByEventId = new Map<string, EventRevisionRecord[]>();
      for (const revRow of revisionsRes.data ?? []) {
        const revEditor = firstOrNull(revRow.editor);
        const editedBy = revRow.edited_by as string;
        const rev: EventRevisionRecord = {
          id: revRow.id as string,
          event_id: revRow.event_id as string,
          family_id: revRow.family_id as string,
          baby_id: revRow.baby_id as string,
          revision_number: Number(revRow.revision_number),
          edited_by: editedBy,
          editor_name: String(
            revEditor?.full_name ||
              memberNameByUserId.get(editedBy) ||
              "Responsável",
          ),
          editor_relationship: relationshipByUserId.get(editedBy) ?? null,
          edited_at: revRow.edited_at as string,
          changed_fields: Array.isArray(revRow.changed_fields)
            ? (revRow.changed_fields as string[])
            : [],
          before_snapshot:
            (revRow.before_snapshot as Record<string, unknown> | null) ?? {},
          after_snapshot:
            (revRow.after_snapshot as Record<string, unknown> | null) ?? {},
        };
        const arr = revisionsByEventId.get(rev.event_id);
        if (arr) {
          arr.push(rev);
        } else {
          revisionsByEventId.set(rev.event_id, [rev]);
        }
      }

      const eventRows = eventsRes.data;
      timelineEvents = (eventRows ?? []).map((row) => {
        const author = firstOrNull(row.author);
        const editor = firstOrNull(row.editor);
        const sleep = firstOrNull(row.sleep) as SleepDetailView | null;
        const feeding = firstOrNull(row.feeding) as FeedingDetailView | null;
        const diaper = firstOrNull(row.diaper) as DiaperDetailView | null;
        const medication = firstOrNull(
          row.medication,
        ) as MedicationDetailView | null;
        const health = firstOrNull(row.health) as HealthNoteDetailView | null;
        const rawPhotos = (
          Array.isArray(row.photos) ? row.photos : []
        ) as RawEventPhotoRow[];
        const activePhotos: EventPhotoView[] = rawPhotos
          .filter((p) => p.deleted_at === null)
          .map((p) => {
            pathsToSign.add(p.storage_path);
            return {
              id: p.id,
              event_id: p.event_id,
              storage_path: p.storage_path,
              signed_url: null,
              mime_type: p.mime_type,
              size_bytes: p.size_bytes,
              uploaded_by: p.uploaded_by,
              created_at: p.created_at,
            };
          });

        const eventId = row.id as string;
        const createdBy = row.created_by as string;
        const updatedBy = (row.updated_by as string | null) ?? null;

        return {
          id: eventId,
          family_id: row.family_id as string,
          baby_id: row.baby_id as string,
          event_type: row.event_type as EventType,
          occurred_at: row.occurred_at as string,
          ended_at: (sleep?.ended_at ?? row.ended_at ?? null) as string | null,
          created_at: row.created_at as string,
          updated_at: row.updated_at as string,
          created_by: createdBy,
          updated_by: updatedBy,
          author_name: String(author?.full_name || "Responsável"),
          author_relationship: relationshipByUserId.get(createdBy) ?? null,
          editor_name: updatedBy
            ? String(
                editor?.full_name ||
                  memberNameByUserId.get(updatedBy) ||
                  "Responsável",
              )
            : null,
          editor_relationship: updatedBy
            ? (relationshipByUserId.get(updatedBy) ?? null)
            : null,
          subtype: (row.subtype as string | null) ?? null,
          notes: (row.notes as string | null) ?? null,
          sleep,
          feeding,
          diaper,
          medication,
          health,
          photos: activePhotos,
          revisions: revisionsByEventId.get(eventId) ?? [],
        };
      });

      const appointmentTitleById = new Map<string, string>();
      appointments = (apptsRes.data ?? []).map((row) => {
        const author = firstOrNull(row.author);
        const editor = firstOrNull(row.editor);
        const updatedBy = (row.updated_by as string | null) ?? null;
        const docId = (row.doctor_id as string | null) ?? null;
        const linkedDoc = docId ? (doctorById.get(docId) ?? null) : null;
        appointmentTitleById.set(row.id as string, row.title as string);
        return {
          id: row.id as string,
          family_id: row.family_id as string,
          baby_id: row.baby_id as string,
          doctor_id: docId,
          doctor: linkedDoc
            ? {
                id: linkedDoc.id,
                full_name: linkedDoc.full_name,
                crm_number: linkedDoc.crm_number,
                crm_state: linkedDoc.crm_state,
                specialty: linkedDoc.specialty,
                clinic_name: linkedDoc.clinic_name,
                is_active: linkedDoc.is_active,
              }
            : null,
          title: row.title as string,
          scheduled_at: row.scheduled_at as string,
          location: (row.location as string | null) ?? null,
          professional_name: (row.professional_name as string | null) ?? null,
          status: row.status as AppointmentStatus,
          reminder_enabled: Boolean(row.reminder_enabled),
          notes: (row.notes as string | null) ?? null,
          created_by: row.created_by as string,
          author_name: String(author?.full_name || "Responsável"),
          updated_by: updatedBy,
          editor_name: updatedBy
            ? String(
                editor?.full_name ||
                  memberNameByUserId.get(updatedBy) ||
                  "Responsável",
              )
            : null,
          deleted_at: (row.deleted_at as string | null) ?? null,
          created_at: row.created_at as string,
          updated_at: row.updated_at as string,
        };
      });

      const attachmentsByVaccineId = new Map<
        string,
        BabyVaccineAttachmentRecord[]
      >();
      for (const attRow of vaccineAttachmentsRes.data ?? []) {
        const storagePath = attRow.storage_path as string;
        pathsToSign.add(storagePath);
        const att: BabyVaccineAttachmentRecord = {
          id: attRow.id as string,
          family_id: attRow.family_id as string,
          baby_id: attRow.baby_id as string,
          vaccine_id: attRow.vaccine_id as string,
          storage_path: storagePath,
          signed_url: null,
          mime_type: attRow.mime_type as string,
          size_bytes: Number(attRow.size_bytes),
          attachment_kind: attRow.attachment_kind as VaccineAttachmentKind,
          caption: (attRow.caption as string | null) ?? null,
          uploaded_by: attRow.uploaded_by as string,
          created_at: attRow.created_at as string,
        };
        const existing = attachmentsByVaccineId.get(att.vaccine_id);
        if (existing) {
          existing.push(att);
        } else {
          attachmentsByVaccineId.set(att.vaccine_id, [att]);
        }
      }

      vaccinationReminderPreferences =
        (vaccReminderPrefsRes.data as VaccinationReminderPreferencesRecord | null) ??
        null;

      vaccines = (vaccinesRes.data ?? []).map((row) => {
        const author = firstOrNull(row.author);
        const editor = firstOrNull(row.editor);
        const updatedBy = (row.updated_by as string | null) ?? null;
        const receiptPath = (row.receipt_storage_path as string | null) ?? null;
        if (receiptPath) {
          pathsToSign.add(receiptPath);
        }
        const docId = (row.doctor_id as string | null) ?? null;
        const linkedDoc = docId ? (doctorById.get(docId) ?? null) : null;
        const vaccineId = row.id as string;
        return {
          id: vaccineId,
          family_id: row.family_id as string,
          baby_id: row.baby_id as string,
          vaccine_name: row.vaccine_name as string,
          vaccine_code: (row.vaccine_code as string | null) ?? null,
          dose_code: (row.dose_code as VaccineDoseCode | null) ?? null,
          schedule_source:
            (row.schedule_source as VaccineScheduleSource | "other" | null) ??
            null,
          schedule_version: (row.schedule_version as string | null) ?? null,
          administered_on: row.administered_on as string,
          administered_time: (row.administered_time as string | null) ?? null,
          dose_label: (row.dose_label as string | null) ?? null,
          manufacturer: (row.manufacturer as string | null) ?? null,
          location_type:
            (row.location_type as VaccineLocationType | null) ?? null,
          clinic_or_location: (row.clinic_or_location as string | null) ?? null,
          lot_number: (row.lot_number as string | null) ?? null,
          doctor_id: docId,
          doctor_label: linkedDoc
            ? linkedDoc.crm_number && linkedDoc.crm_state
              ? `${linkedDoc.full_name} · CRM ${linkedDoc.crm_number}/${linkedDoc.crm_state}`
              : linkedDoc.full_name
            : null,
          professional_name: (row.professional_name as string | null) ?? null,
          administration_route:
            (row.administration_route as string | null) ?? null,
          anatomical_site: (row.anatomical_site as string | null) ?? null,
          adverse_reaction_notes:
            (row.adverse_reaction_notes as string | null) ?? null,
          record_origin:
            (row.record_origin as VaccineRecordOrigin | undefined) ??
            "manual_family",
          is_historical_entry: Boolean(row.is_historical_entry),
          verification_status:
            (row.verification_status as VaccineVerificationStatus | undefined) ??
            "family_reported",
          needs_review: Boolean(row.needs_review),
          review_reason: (row.review_reason as string | null) ?? null,
          receipt_storage_path: receiptPath,
          receipt_signed_url: null,
          attachments: attachmentsByVaccineId.get(vaccineId) ?? [],
          notes: (row.notes as string | null) ?? null,
          created_by: row.created_by as string,
          author_name: String(author?.full_name || "Responsável"),
          updated_by: updatedBy,
          editor_name: updatedBy
            ? String(
                editor?.full_name ||
                  memberNameByUserId.get(updatedBy) ||
                  "Responsável",
              )
            : null,
          deleted_at: (row.deleted_at as string | null) ?? null,
          created_at: row.created_at as string,
          updated_at: row.updated_at as string,
        };
      });

      growthMeasurements = (growthRes.data ?? []).map((row) => {
        const author = firstOrNull(row.author);
        const editor = firstOrNull(row.editor);
        const updatedBy = (row.updated_by as string | null) ?? null;
        const apptId = (row.appointment_id as string | null) ?? null;
        const docId = (row.doctor_id as string | null) ?? null;
        const linkedDoc = docId ? (doctorById.get(docId) ?? null) : null;
        return {
          id: row.id as string,
          family_id: row.family_id as string,
          baby_id: row.baby_id as string,
          measured_on: row.measured_on as string,
          measured_time: (row.measured_time as string | null) ?? null,
          weight_kg:
            row.weight_kg !== null && row.weight_kg !== undefined
              ? Number(row.weight_kg)
              : null,
          height_cm:
            row.height_cm !== null && row.height_cm !== undefined
              ? Number(row.height_cm)
              : null,
          height_measurement_method:
            (row.height_measurement_method as HeightMeasurementMethod | null) ??
            null,
          head_circumference_cm:
            row.head_circumference_cm !== null &&
            row.head_circumference_cm !== undefined
              ? Number(row.head_circumference_cm)
              : null,
          appointment_id: apptId,
          appointment_title: apptId
            ? (appointmentTitleById.get(apptId) ?? null)
            : null,
          doctor_id: docId,
          doctor_label: linkedDoc
            ? linkedDoc.crm_number && linkedDoc.crm_state
              ? `${linkedDoc.full_name} · CRM ${linkedDoc.crm_number}/${linkedDoc.crm_state}`
              : linkedDoc.full_name
            : null,
          notes: (row.notes as string | null) ?? null,
          created_by: row.created_by as string,
          author_name: String(author?.full_name || "Responsável"),
          updated_by: updatedBy,
          editor_name: updatedBy
            ? String(
                editor?.full_name ||
                  memberNameByUserId.get(updatedBy) ||
                  "Responsável",
              )
            : null,
          deleted_at: (row.deleted_at as string | null) ?? null,
          created_at: row.created_at as string,
          updated_at: row.updated_at as string,
        };
      });
    }

    // Gera URLs assinadas de curta duração (5 min) sob a sessão autenticada e RLS do Storage
    const pathList = [...pathsToSign];
    if (pathList.length > 0) {
      const { data: signedRows } = await supabase.storage
        .from(PRIVATE_MEDIA_BUCKET)
        .createSignedUrls(pathList, SIGNED_URL_TTL_SECONDS);

      const signedByPath = new Map<string, string>();
      for (const row of signedRows ?? []) {
        if (row.path && row.signedUrl) {
          signedByPath.set(row.path, row.signedUrl);
        }
      }

      babies = babies.map((baby) => ({
        ...baby,
        avatar_signed_url: baby.avatar_storage_path
          ? (signedByPath.get(baby.avatar_storage_path) ?? null)
          : null,
      }));

      timelineEvents = timelineEvents.map((ev) => ({
        ...ev,
        photos: (ev.photos ?? []).map((p) => ({
          ...p,
          signed_url: signedByPath.get(p.storage_path) ?? null,
        })),
      }));

      vaccines = vaccines.map((v) => ({
        ...v,
        receipt_signed_url: v.receipt_storage_path
          ? (signedByPath.get(v.receipt_storage_path) ?? null)
          : null,
        attachments: (v.attachments ?? []).map((att) => ({
          ...att,
          signed_url: signedByPath.get(att.storage_path) ?? null,
        })),
      }));
    }

    const [notifRes, notifPrefsRes] = await Promise.all([
      supabase
        .from("notifications")
        .select(
          "id, family_id, recipient_user_id, event_id, title, body, read_at, created_at",
        )
        .eq("family_id", famId)
        .eq("recipient_user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(30),
      supabase
        .from("notification_preferences")
        .select(
          "id, family_id, user_id, enabled_categories, daily_summary_enabled, daily_summary_hour, hide_sensitive_preview, quiet_hours_enabled, quiet_start_hour, quiet_end_hour",
        )
        .eq("family_id", famId)
        .eq("user_id", user.id)
        .maybeSingle(),
    ]);

    notifications = (notifRes.data as NotificationRecord[] | null) ?? [];
    notificationPreferences =
      (notifPrefsRes.data as NotificationPreferencesRecord | null) ?? null;

    if (selectedMembership.role === "admin") {
      const [invResult, auditResult] = await Promise.all([
        supabase
          .from("family_invitations")
          .select(
            "id, family_id, invited_email, role, all_babies_access, permissions, status, expires_at, created_at, accepted_at, revoked_at",
          )
          .eq("family_id", famId)
          .order("created_at", { ascending: false })
          .limit(20),
        supabase
          .from("audit_logs")
          .select(
            "id, family_id, actor_user_id, entity_type, entity_id, action, changed_fields, created_at",
          )
          .eq("family_id", famId)
          .order("created_at", { ascending: false })
          .limit(30),
      ]);

      invitations = (invResult.data as FamilyInvitationRecord[] | null) ?? [];
      auditLogs = (auditResult.data as AuditLogRecord[] | null) ?? [];
    }
  }

  return (
    <FamilyWorkspace
      userId={user.id}
      userEmail={user.email ?? ""}
      profile={profile}
      memberships={memberships}
      activeFamilyId={selectedMembership?.family.id ?? null}
      babies={babies}
      activeBabyId={selectedBabyId}
      memberBabyAccess={memberBabyAccess}
      timelineEvents={timelineEvents}
      doctors={doctors}
      appointments={appointments}
      vaccines={vaccines}
      vaccinationReminderPreferences={vaccinationReminderPreferences}
      growthMeasurements={growthMeasurements}
      members={members}
      invitations={invitations}
      auditLogs={auditLogs}
      notifications={notifications}
      notificationPreferences={notificationPreferences}
    />
  );
}
