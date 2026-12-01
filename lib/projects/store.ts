import "server-only";
import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PAYMENT_0010_DEFAULTS, PROJECT_0010_DEFAULTS } from "@/lib/crm/constants";
import { createServiceClient } from "@/lib/supabase/admin";
import { isCrmFixture } from "@/lib/supabase/env";
import type {
  ActivityLogRow,
  ClientRow,
  ProjectCredentialEventRow,
  ProjectCredentialRow,
  ProjectLinkRow,
  ProjectNoteRow,
  ProjectPaymentRow,
  ProjectRenewalRow,
  ProjectRow,
  ProjectTaskRow,
} from "@/lib/supabase/types";

/**
 * Server-side data access for the project hub (contract → project sync, links, renewals,
 * notes, credential vault). Same idea as lib/documents/repo.ts: one small interface,
 * two implementations —
 * - Supabase: admin calls pass the RLS-scoped cookie session; the public signing action
 *   passes the service client (after its own token + gate checks).
 * - Fixture (`CRM_FIXTURE=1 npm run dev` only): a JSON file in the OS temp dir, seeded
 *   from lib/crm/fixture.ts, so signing → project → vault works without a database. It
 *   mirrors the 0010 unique keys, the paid_amount trigger and the append-only audit table.
 */

export type HubTables = {
  clients: ClientRow;
  projects: ProjectRow;
  project_tasks: ProjectTaskRow;
  project_payments: ProjectPaymentRow;
  activity_log: ActivityLogRow;
  project_links: ProjectLinkRow;
  project_renewals: ProjectRenewalRow;
  project_notes: ProjectNoteRow;
  project_credentials: ProjectCredentialRow;
  project_credential_events: ProjectCredentialEventRow;
};
export type HubTable = keyof HubTables;

type Value = string | number | boolean | null;
export type Match<T> = Partial<{ [K in keyof T]: Value }>;
export type SelectOptions<T> = {
  columns?: readonly (keyof T & string)[];
  order?: { column: keyof T & string; ascending?: boolean }[];
  limit?: number;
};

export class StoreError extends Error {
  constructor(
    message: string,
    readonly code: string | null = null,
  ) {
    super(message);
  }
}

export const isUniqueViolation = (error: unknown) => error instanceof StoreError && error.code === "23505";

export interface ProjectStore {
  readonly fixture: boolean;
  select<K extends HubTable>(table: K, match: Match<HubTables[K]>, opts?: SelectOptions<HubTables[K]>): Promise<HubTables[K][]>;
  insert<K extends HubTable>(table: K, row: Partial<HubTables[K]>): Promise<HubTables[K]>;
  update<K extends HubTable>(table: K, match: Match<HubTables[K]>, patch: Partial<HubTables[K]>): Promise<HubTables[K][]>;
  remove<K extends HubTable>(table: K, match: Match<HubTables[K]>): Promise<number>;
}

const MISSING_0010 =
  "프로젝트 허브 테이블이 아직 없어요. supabase/migrations/0010_project_hub.sql 을 먼저 적용해 주세요.";

// ---------------------------------------------------------------------------
// Supabase
// ---------------------------------------------------------------------------

class SupabaseStore implements ProjectStore {
  readonly fixture = false;
  // Untyped on purpose: table names are generic here, rows are typed by HubTables.
  constructor(private db: SupabaseClient) {}

  private fail(table: string, error: { message: string; code?: string }): never {
    if (["42P01", "42703", "PGRST204", "PGRST205"].includes(error.code ?? "") || /schema cache/i.test(error.message)) {
      throw new StoreError(MISSING_0010, error.code ?? null);
    }
    throw new StoreError(`${table}: ${error.message}`, error.code ?? null);
  }

  async select<K extends HubTable>(table: K, match: Match<HubTables[K]>, opts: SelectOptions<HubTables[K]> = {}) {
    let query = this.db.from(table).select(opts.columns?.join(",") ?? "*");
    for (const [column, value] of Object.entries(match)) {
      query = value === null ? query.is(column, null) : query.eq(column, value as Value);
    }
    for (const o of opts.order ?? []) query = query.order(o.column, { ascending: o.ascending ?? true });
    const { data, error } = await query.limit(opts.limit ?? 2000);
    if (error) this.fail(table, error);
    return (data ?? []) as unknown as HubTables[K][];
  }

  async insert<K extends HubTable>(table: K, row: Partial<HubTables[K]>) {
    const { data, error } = await this.db.from(table).insert(row as Record<string, unknown>).select("*").single();
    if (error) this.fail(table, error);
    return data as HubTables[K];
  }

  async update<K extends HubTable>(table: K, match: Match<HubTables[K]>, patch: Partial<HubTables[K]>) {
    let query = this.db.from(table).update(patch as Record<string, unknown>);
    for (const [column, value] of Object.entries(match)) query = query.eq(column, value as Value);
    const { data, error } = await query.select("*");
    if (error) this.fail(table, error);
    return (data ?? []) as HubTables[K][];
  }

  async remove<K extends HubTable>(table: K, match: Match<HubTables[K]>) {
    let query = this.db.from(table).delete({ count: "exact" });
    for (const [column, value] of Object.entries(match)) query = query.eq(column, value as Value);
    const { error, count } = await query;
    if (error) this.fail(table, error);
    return count ?? 0;
  }
}

// ---------------------------------------------------------------------------
// Fixture (dev only)
// ---------------------------------------------------------------------------

type FixtureData = { [K in HubTable]: HubTables[K][] };

const FIXTURE_FILE = path.join(/*turbopackIgnore: true*/ os.tmpdir(), "pluck-projects-fixture.json");

const kstToday = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);

function defaultsFor(table: HubTable, now: string): Record<string, unknown> {
  switch (table) {
    case "clients":
      return { company: null, email: null, phone: null, memo: null };
    case "projects":
      return {
        inquiry_id: null,
        type: "other",
        status: "planning",
        start_date: null,
        due_date: null,
        contract_amount: 0,
        paid_amount: 0,
        repo_url: null,
        live_url: null,
        notes: null,
        ...PROJECT_0010_DEFAULTS,
      };
    case "project_tasks":
      return { done: false, due_date: null, sort: 0 };
    case "project_payments":
      return { due_date: null, paid_at: null, ...PAYMENT_0010_DEFAULTS };
    case "activity_log":
      return { detail: {} };
    case "project_links":
      return { kind: "other", sort: 0 };
    case "project_renewals":
      return { updated_at: now, kind: "other", auto_renew: false, owner: "client", notes: null };
    case "project_notes":
      return { kind: "memo", happened_on: kstToday() };
    case "project_credentials":
      return {
        updated_at: now,
        service: "other",
        login_id: null,
        url: null,
        notes: null,
        owner: "client",
        secret_ciphertext: null,
        secret_iv: null,
        secret_tag: null,
        key_version: null,
      };
    case "project_credential_events":
      return { credential_id: null, detail: {} };
  }
}

/** Unique columns the 0010 migration enforces (NULLs never collide). */
const UNIQUE: Partial<Record<HubTable, string>> = {
  projects: "contract_id",
  project_payments: "schedule_key",
};

const TOUCHED: HubTable[] = ["project_renewals", "project_credentials"];

function matches(row: object, match: object) {
  return Object.entries(match).every(([k, v]) => (row as Record<string, unknown>)[k] === v);
}

class FixtureStore implements ProjectStore {
  readonly fixture = true;

  private async read(): Promise<FixtureData> {
    try {
      const data = JSON.parse(await fs.readFile(/*turbopackIgnore: true*/ FIXTURE_FILE, "utf8")) as Partial<FixtureData>;
      return { ...(await emptyData()), ...data } as FixtureData;
    } catch {
      return seedData();
    }
  }

  private async write(data: FixtureData) {
    await fs.writeFile(/*turbopackIgnore: true*/ FIXTURE_FILE, JSON.stringify(data), "utf8");
  }

  async all() {
    return this.read();
  }

  async select<K extends HubTable>(table: K, match: Match<HubTables[K]>, opts: SelectOptions<HubTables[K]> = {}) {
    const d = await this.read();
    let rows = (d[table] as HubTables[K][]).filter((r) => matches(r, match));
    for (const o of [...(opts.order ?? [])].reverse()) {
      const dir = o.ascending === false ? -1 : 1;
      rows = [...rows].sort((a, b) => {
        const x = a[o.column] as unknown as string | number | null;
        const y = b[o.column] as unknown as string | number | null;
        if (x === y) return 0;
        if (x === null) return 1;
        if (y === null) return -1;
        return (x < y ? -1 : 1) * dir;
      });
    }
    rows = rows.slice(0, opts.limit ?? 2000);
    if (!opts.columns) return rows.map((r) => ({ ...r }));
    return rows.map((r) => Object.fromEntries(opts.columns!.map((c) => [c, r[c]])) as unknown as HubTables[K]);
  }

  private checkUnique(d: FixtureData, table: HubTable, row: Record<string, unknown>) {
    const column = UNIQUE[table];
    if (!column || row[column] == null) return;
    const clash = (d[table] as unknown as Record<string, unknown>[]).some((r) => r.id !== row.id && r[column] === row[column]);
    if (clash) throw new StoreError(`${table}: duplicate key value violates unique constraint (${column})`, "23505");
  }

  /** Mirrors public.sync_project_paid_amount(). */
  private syncPaid(d: FixtureData, projectIds: Iterable<string>) {
    for (const id of projectIds) {
      const project = d.projects.find((p) => p.id === id);
      if (!project) continue;
      project.paid_amount = d.project_payments
        .filter((p) => p.project_id === id && p.paid_at)
        .reduce((sum, p) => sum + Number(p.amount), 0);
    }
  }

  async insert<K extends HubTable>(table: K, row: Partial<HubTables[K]>) {
    const d = await this.read();
    const now = new Date().toISOString();
    const full = { id: randomUUID(), created_at: now, ...defaultsFor(table, now), ...row } as Record<string, unknown>;
    this.checkUnique(d, table, full);
    (d[table] as unknown as Record<string, unknown>[]).push(full);
    if (table === "project_payments") this.syncPaid(d, [String(full.project_id)]);
    await this.write(d);
    return full as unknown as HubTables[K];
  }

  async update<K extends HubTable>(table: K, match: Match<HubTables[K]>, patch: Partial<HubTables[K]>) {
    if (table === "project_credential_events") {
      throw new StoreError("project_credential_events is append-only", "23514");
    }
    const d = await this.read();
    const rows = d[table] as unknown as Record<string, unknown>[];
    const changed: Record<string, unknown>[] = [];
    const projects = new Set<string>();
    for (let i = 0; i < rows.length; i++) {
      if (!matches(rows[i], match)) continue;
      const next = { ...rows[i], ...patch, ...(TOUCHED.includes(table) ? { updated_at: new Date().toISOString() } : {}) };
      this.checkUnique(d, table, next);
      projects.add(String(rows[i].project_id));
      projects.add(String(next.project_id));
      rows[i] = next;
      changed.push(next);
    }
    if (table === "project_payments") this.syncPaid(d, projects);
    await this.write(d);
    return changed as unknown as HubTables[K][];
  }

  async remove<K extends HubTable>(table: K, match: Match<HubTables[K]>) {
    if (table === "project_credential_events") {
      throw new StoreError("project_credential_events is append-only", "23514");
    }
    const d = await this.read();
    const rows = d[table] as unknown as Record<string, unknown>[];
    const gone = rows.filter((r) => matches(r, match));
    (d as unknown as Record<string, unknown[]>)[table] = rows.filter((r) => !matches(r, match));
    if (table === "projects") {
      // on delete cascade (events are kept, like the real table).
      const ids = new Set(gone.map((r) => r.id));
      for (const child of ["project_tasks", "project_payments", "project_links", "project_renewals", "project_notes", "project_credentials"] as const) {
        (d as unknown as Record<string, { project_id: string }[]>)[child] = d[child].filter((r) => !ids.has(r.project_id));
      }
    }
    if (table === "project_payments") this.syncPaid(d, new Set(gone.map((r) => String(r.project_id))));
    await this.write(d);
    return gone.length;
  }
}

async function emptyData(): Promise<FixtureData> {
  return {
    clients: [],
    projects: [],
    project_tasks: [],
    project_payments: [],
    activity_log: [],
    project_links: [],
    project_renewals: [],
    project_notes: [],
    project_credentials: [],
    project_credential_events: [],
  };
}

async function seedData(): Promise<FixtureData> {
  const f = await import("@/lib/crm/fixture");
  return {
    ...(await emptyData()),
    clients: structuredClone(f.fixtureClients),
    projects: structuredClone(f.fixtureProjects),
    project_tasks: structuredClone(f.fixtureTasks),
    project_payments: structuredClone(f.fixturePayments),
    activity_log: structuredClone(f.fixtureActivity),
  };
}

// ---------------------------------------------------------------------------

/** Admin access: RLS-scoped session client. */
export function adminProjectStore(session: SupabaseClient | null): ProjectStore {
  if (isCrmFixture()) return new FixtureStore();
  if (!session) throw new Error("관리자 세션이 없어요.");
  return new SupabaseStore(session);
}

/** Public signing path: service role, after the caller validated the token + gate. */
export function publicProjectStore(): ProjectStore | null {
  if (isCrmFixture()) return new FixtureStore();
  const service = createServiceClient();
  return service ? new SupabaseStore(service) : null;
}

/** Fixture mode: the CRM tables the admin shell seeds its cache with (store file wins). */
export async function fixtureCrmTables() {
  const d = await new FixtureStore().all();
  return {
    clients: d.clients,
    projects: d.projects,
    tasks: d.project_tasks,
    payments: d.project_payments,
    activity: d.activity_log,
  };
}
