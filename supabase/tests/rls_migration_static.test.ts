import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const REPO_ROOT = resolve(__dirname, "../..");
const MIGRATIONS_DIR = join(REPO_ROOT, "supabase/migrations");

function readAllMigrations(): string {
  const files = readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  return files
    .map((file) => readFileSync(join(MIGRATIONS_DIR, file), "utf8"))
    .join("\n");
}

function walkSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === ".next" || entry === "dist") {
      continue;
    }
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      results.push(...walkSourceFiles(full));
    } else if (/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(entry)) {
      results.push(full);
    }
  }
  return results;
}

describe("Guardião de segurança das migrations e variáveis (Fase 1)", () => {
  const sql = readAllMigrations();

  it("habilita e força RLS em 100% das tabelas criadas em public", () => {
    const tableMatches = [...sql.matchAll(/CREATE TABLE public\.([a-z_]+)/g)];
    const tables = tableMatches.map((m) => m[1]).filter(Boolean) as string[];

    expect(tables.length).toBeGreaterThanOrEqual(25);
    expect(tables).toContain("baby_appointments");
    expect(tables).toContain("baby_vaccines");
    expect(tables).toContain("baby_growth_measurements");
    expect(tables).toContain("doctors");
    expect(tables).toContain("baby_birth_details");
    expect(tables).toContain("baby_vaccine_attachments");
    expect(tables).toContain("vaccination_reminder_preferences");
    expect(tables).toContain("baby_event_revisions");

    for (const table of tables) {
      expect(sql).toContain(
        `ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`,
      );
      expect(sql).toContain(
        `ALTER TABLE public.${table} FORCE ROW LEVEL SECURITY;`,
      );
    }
  });

  it("garante integridade de sono único em andamento e chave composta família+bebê", () => {
    expect(sql).toContain("uq_one_active_sleep_per_baby");
    expect(sql).toContain("FOREIGN KEY (baby_id, family_id)");
    expect(sql).toContain("ended_at IS NULL OR ended_at >= started_at");
  });

  it("garante que o bucket de fotos de crianças seja estritamente privado (public = false) e limitado a 5 MB", () => {
    expect(sql).toContain("'baby-private-media'");
    expect(sql).toContain("false,");
    expect(sql).toContain("5242880");
    expect(sql).not.toMatch(/public\s*=\s*true/i);
  });

  it("garante que convites salvem apenas hash SHA-256 e protejam o último administrador", () => {
    expect(sql).toContain("encode(digest(v_raw_token, 'sha256'), 'hex')");
    expect(sql).toContain("lower(v_inv.invited_email) <> v_user_email");
    expect(sql).toContain("Não é possível revogar o último administrador ativo da família.");
    expect(sql).toContain("REVOKE ALL ON FUNCTION public.accept_family_invitation");
    expect(sql).toContain("REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;");
    expect(sql).toContain("REVOKE INSERT, UPDATE, DELETE ON public.audit_logs FROM authenticated;");
    expect(sql).toContain("REVOKE INSERT, UPDATE, DELETE ON public.baby_event_revisions FROM authenticated;");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.record_sleep_event");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.record_feeding_event");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.record_diaper_event");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.record_medication_event");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.record_health_note_event");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.soft_delete_event_photo");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.dispatch_event_notifications");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.mark_all_notifications_read");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.update_baby_event");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.protect_immutable_record_fields");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.can_edit_baby_event_row");
    expect(sql).toContain("CONCURRENT_EDIT_CONFLICT");
    expect(sql).toContain("supabase_realtime");
    expect(sql).toContain("event_type NOT IN ('health_note', 'medication')");
    expect(sql).toContain("SECURITY INVOKER");
  });

  it("garante que SUPABASE_SERVICE_ROLE_KEY nunca apareça em código cliente ou variáveis públicas", () => {
    const envExample = readFileSync(join(REPO_ROOT, ".env.example"), "utf8");
    expect(envExample).not.toMatch(/NEXT_PUBLIC_.*SERVICE_ROLE/);
    expect(envExample).not.toMatch(/EXPO_PUBLIC_.*SERVICE_ROLE/);

    const clientDirs = [
      join(REPO_ROOT, "apps/web/src"),
      join(REPO_ROOT, "packages/supabase-client/src"),
    ];

    for (const dir of clientDirs) {
      for (const file of walkSourceFiles(dir)) {
        const content = readFileSync(file, "utf8");
        expect(content, `Segredo detectado em ${file}`).not.toContain(
          "SUPABASE_SERVICE_ROLE_KEY",
        );
        expect(content, `Segredo OAuth detectado em ${file}`).not.toContain(
          "GOOGLE_CLIENT_SECRET",
        );
      }
    }

    // Auditoria adicional no bundle web compilado (.next/static) quando disponível após `pnpm build`
    const builtStaticDir = join(REPO_ROOT, "apps/web/.next/static");
    if (existsSync(builtStaticDir)) {
      const scanBuiltJs = (dir: string): string[] => {
        const out: string[] = [];
        for (const entry of readdirSync(dir)) {
          const full = join(dir, entry);
          const stat = statSync(full);
          if (stat.isDirectory()) {
            out.push(...scanBuiltJs(full));
          } else if (entry.endsWith(".js")) {
            out.push(full);
          }
        }
        return out;
      };
      const chunks = scanBuiltJs(builtStaticDir);
      expect(chunks.length).toBeGreaterThan(0);
      for (const chunk of chunks) {
        const content = readFileSync(chunk, "utf8");
        expect(content, `Segredo no bundle compilado ${chunk}`).not.toContain(
          "SUPABASE_SERVICE_ROLE_KEY",
        );
        expect(content, `Segredo OAuth no bundle compilado ${chunk}`).not.toContain(
          "GOOGLE_CLIENT_SECRET",
        );
      }
    }
  });
});
