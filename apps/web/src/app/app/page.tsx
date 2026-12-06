import { redirect } from "next/navigation";
import {
  DEFAULT_ROLE_PERMISSIONS,
  type AuditLogRecord,
  type FamilyInvitationRecord,
  type FamilyMemberRecord,
  type FamilyPermissions,
  type FamilyRecord,
  type FamilyRole,
  type ProfileRecord,
} from "@babycare/types";
import { DEFAULT_FAMILY_TIMEZONE } from "@babycare/validation";
import {
  FamilyWorkspace,
  type UserFamilyMembership,
} from "@/components/FamilyWorkspace";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

interface AppPageProps {
  searchParams: Promise<{ familia?: string }>;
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
    .select("id, full_name, preferred_timezone, created_at, updated_at")
    .eq("id", user.id)
    .maybeSingle();

  const profile: ProfileRecord = (profileData as ProfileRecord | null) ?? {
    id: user.id,
    full_name: String(user.user_metadata?.full_name ?? ""),
    preferred_timezone: DEFAULT_FAMILY_TIMEZONE,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  // Busca associações ativas do usuário (filtradas e garantidas pela RLS)
  const { data: memberRows } = await supabase
    .from("family_members")
    .select(
      "family_id, role, permissions, all_babies_access, families(id, name, default_timezone, created_by, archived_at, created_at, updated_at)",
    )
    .eq("user_id", user.id)
    .eq("status", "active")
    .order("joined_at", { ascending: true });

  const memberships: UserFamilyMembership[] = (memberRows ?? [])
    .map((row) => {
      const famRaw = Array.isArray(row.families) ? row.families[0] : row.families;
      if (!famRaw) return null;
      const role = row.role as FamilyRole;
      const perms = {
        ...DEFAULT_ROLE_PERMISSIONS[role],
        ...((row.permissions as Partial<FamilyPermissions> | null) ?? {}),
      };
      return {
        family: famRaw as FamilyRecord,
        role,
        permissions: perms,
        allBabiesAccess: Boolean(row.all_babies_access),
      };
    })
    .filter((item): item is UserFamilyMembership => item !== null);

  const selectedMembership =
    memberships.find((m) => m.family.id === params.familia) ??
    memberships[0] ??
    null;

  let members: FamilyMemberRecord[] = [];
  let invitations: FamilyInvitationRecord[] = [];
  let auditLogs: AuditLogRecord[] = [];

  if (selectedMembership) {
    const famId = selectedMembership.family.id;

    const { data: famMembers } = await supabase
      .from("family_members")
      .select(
        "id, family_id, user_id, role, status, all_babies_access, permissions, joined_at, revoked_at, profile:profiles!family_members_user_id_fkey(id, full_name)",
      )
      .eq("family_id", famId)
      .order("joined_at", { ascending: true });

    members = (famMembers ?? []).map((row) => {
      const prof = Array.isArray(row.profile) ? row.profile[0] : row.profile;
      const role = row.role as FamilyRole;
      return {
        id: row.id as string,
        family_id: row.family_id as string,
        user_id: row.user_id as string,
        role,
        status: row.status as FamilyMemberRecord["status"],
        all_babies_access: Boolean(row.all_babies_access),
        permissions: {
          ...DEFAULT_ROLE_PERMISSIONS[role],
          ...((row.permissions as Partial<FamilyPermissions> | null) ?? {}),
        },
        joined_at: row.joined_at as string,
        revoked_at: (row.revoked_at as string | null) ?? null,
        profile: prof
          ? { id: prof.id as string, full_name: String(prof.full_name ?? "") }
          : undefined,
      };
    });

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
      members={members}
      invitations={invitations}
      auditLogs={auditLogs}
    />
  );
}
