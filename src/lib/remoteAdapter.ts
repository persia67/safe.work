// Optional REST client that mirrors the localDB.from() query builder.
// Activated only when VITE_SERVER_URL is set at build time. When active,
// every table CRUD flows to the internal-company server (SQLite-backed).
//
// The adapter keeps a shadow copy in IndexedDB for offline reads.

import { putRow, getAll, updateRow, deleteRow } from './localDB.helpers';
import { offlineStorage } from './offlineStorage';

const BASE = (import.meta as any).env?.VITE_SERVER_URL || '';
export const REMOTE_ENABLED = !!BASE;

function authHeaders(): Record<string, string> {
  try {
    const raw = localStorage.getItem('hse_local_session_v1');
    if (!raw) return {};
    const s = JSON.parse(raw);
    return s?.access_token ? { Authorization: `Bearer ${s.access_token}` } : {};
  } catch { return {}; }
}

async function req(path: string, init?: RequestInit) {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...authHeaders(), ...(init?.headers || {}) },
  });
  if (!res.ok) throw new Error(`server ${res.status}: ${await res.text()}`);
  return res.status === 204 ? null : res.json();
}

interface Filter { col: string; op: string; val: any }

export class RemoteQuery {
  private filters: Filter[] = [];
  private orderCol?: string;
  private orderAsc = true;
  private limitN?: number;
  private mode: 'select' | 'insert' | 'update' | 'delete' = 'select';
  private payload: any = null;
  private wantSingle = false;

  constructor(private table: string) {}

  select() { return this; }
  eq(c: string, v: any) { this.filters.push({ col: c, op: 'eq', val: v }); return this; }
  neq(c: string, v: any) { this.filters.push({ col: c, op: 'neq', val: v }); return this; }
  in(c: string, v: any[]) { this.filters.push({ col: c, op: 'in', val: v }); return this; }
  gte(c: string, v: any) { this.filters.push({ col: c, op: 'gte', val: v }); return this; }
  lte(c: string, v: any) { this.filters.push({ col: c, op: 'lte', val: v }); return this; }
  order(c: string, o?: { ascending?: boolean }) { this.orderCol = c; this.orderAsc = o?.ascending !== false; return this; }
  limit(n: number) { this.limitN = n; return this; }
  single() { this.wantSingle = true; return this; }
  maybeSingle() { this.wantSingle = true; return this; }
  insert(row: any) { this.mode = 'insert'; this.payload = row; return this; }
  upsert(row: any) { this.mode = 'insert'; this.payload = row; return this; }
  update(row: any) { this.mode = 'update'; this.payload = row; return this; }
  delete() { this.mode = 'delete'; return this; }

  private query() {
    const p = new URLSearchParams();
    for (const f of this.filters) p.append(`${f.op}:${f.col}`, JSON.stringify(f.val));
    if (this.orderCol) p.append('order', `${this.orderCol}:${this.orderAsc ? 'asc' : 'desc'}`);
    if (this.limitN != null) p.append('limit', String(this.limitN));
    return p.toString() ? `?${p.toString()}` : '';
  }

  async run(): Promise<{ data: any; error: any }> {
    try {
      const path = `/api/${this.table}`;
      if (this.mode === 'select') {
        const rows = await req(path + this.query());
        // shadow cache
        try { for (const r of rows || []) await putRow(this.table, r); } catch { /* ignore shadow cache error */ }
        return { data: this.wantSingle ? (rows?.[0] ?? null) : rows, error: null };
      }
      if (this.mode === 'insert') {
        const rows = Array.isArray(this.payload) ? this.payload : [this.payload];
        const saved = await req(path, { method: 'POST', body: JSON.stringify(rows) });
        try { for (const r of saved || []) await putRow(this.table, r); } catch {}
        return { data: this.wantSingle ? saved?.[0] ?? saved : saved, error: null };
      }
      if (this.mode === 'update') {
        const saved = await req(path + this.query(), { method: 'PATCH', body: JSON.stringify(this.payload) });
        // shadow cache update
        try {
          let localRows = await getAll(this.table);
          for (const f of this.filters) {
            if (f.op === 'eq') localRows = localRows.filter((r) => r[f.col] === f.val);
            else if (f.op === 'neq') localRows = localRows.filter((r) => r[f.col] !== f.val);
            else if (f.op === 'in') localRows = localRows.filter((r) => Array.isArray(f.val) && f.val.includes(r[f.col]));
          }
          for (const r of localRows) {
            await updateRow(this.table, r.id, this.payload);
          }
        } catch { /* ignore shadow cache update error */ }
        return { data: saved, error: null };
      }
      if (this.mode === 'delete') {
        await req(path + this.query(), { method: 'DELETE' });
        // shadow cache delete
        try {
          let localRows = await getAll(this.table);
          for (const f of this.filters) {
            if (f.op === 'eq') localRows = localRows.filter((r) => r[f.col] === f.val);
            else if (f.op === 'neq') localRows = localRows.filter((r) => r[f.col] !== f.val);
            else if (f.op === 'in') localRows = localRows.filter((r) => Array.isArray(f.val) && f.val.includes(r[f.col]));
          }
          for (const r of localRows) {
            await deleteRow(this.table, r.id);
          }
        } catch { /* ignore shadow cache delete error */ }
        return { data: null, error: null };
      }
      return { data: null, error: { message: 'unknown mode' } };
    } catch (e: any) {
      // Fallback to local execution and queue on network failure
      if (this.mode === 'select') {
        try {
          const local = await getAll(this.table);
          return { data: this.wantSingle ? (local[0] ?? null) : local, error: null };
        } catch { /* ignore local read error */ }
      }
      
      if (this.mode === 'insert') {
        try {
          const rows = Array.isArray(this.payload) ? this.payload : [this.payload];
          const saved: any[] = [];
          for (const r of rows) {
            const rowWithId = { id: r.id || crypto.randomUUID(), ...r };
            await putRow(this.table, rowWithId);
            saved.push(rowWithId);
          }
          await offlineStorage.addPendingOperation({
            table: this.table,
            operation: 'insert',
            data: this.payload,
          });
          return { data: this.wantSingle ? saved[0] : saved, error: null };
        } catch (localErr: any) {
          return { data: null, error: { message: `Local save failed: ${localErr?.message || String(localErr)}` } };
        }
      }

      if (this.mode === 'update') {
        try {
          let localRows = await getAll(this.table);
          for (const f of this.filters) {
            if (f.op === 'eq') {
              localRows = localRows.filter((r) => r[f.col] === f.val);
            } else if (f.op === 'neq') {
              localRows = localRows.filter((r) => r[f.col] !== f.val);
            } else if (f.op === 'in') {
              localRows = localRows.filter((r) => Array.isArray(f.val) && f.val.includes(r[f.col]));
            }
          }
          
          const saved: any[] = [];
          for (const r of localRows) {
            const u = await updateRow(this.table, r.id, this.payload);
            if (u) saved.push(u);
          }
          
          await offlineStorage.addPendingOperation({
            table: this.table,
            operation: 'update',
            data: { query: this.query(), payload: this.payload },
          });
          return { data: this.wantSingle ? saved[0] ?? null : saved, error: null };
        } catch (localErr: any) {
          return { data: null, error: { message: `Local update failed: ${localErr?.message || String(localErr)}` } };
        }
      }

      if (this.mode === 'delete') {
        try {
          let localRows = await getAll(this.table);
          for (const f of this.filters) {
            if (f.op === 'eq') {
              localRows = localRows.filter((r) => r[f.col] === f.val);
            } else if (f.op === 'neq') {
              localRows = localRows.filter((r) => r[f.col] !== f.val);
            } else if (f.op === 'in') {
              localRows = localRows.filter((r) => Array.isArray(f.val) && f.val.includes(r[f.col]));
            }
          }
          
          for (const r of localRows) {
            await deleteRow(this.table, r.id);
          }
          
          await offlineStorage.addPendingOperation({
            table: this.table,
            operation: 'delete',
            data: { query: this.query() },
          });
          return { data: localRows, error: null };
        } catch (localErr: any) {
          return { data: null, error: { message: `Local delete failed: ${localErr?.message || String(localErr)}` } };
        }
      }

      return { data: null, error: { message: e?.message || 'network error' } };
    }
  }

  then<R1, R2>(ok?: any, err?: any) { return this.run().then(ok, err); }
}

export function remoteFrom(table: string) { return new RemoteQuery(table); }
