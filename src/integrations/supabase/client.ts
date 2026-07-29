// Local-first adapter that exposes the same API surface as `@supabase/supabase-js`
// but reads/writes from the local IndexedDB-backed store. No network calls.
//
// This file intentionally keeps the export name `supabase` so every existing
// `import { supabase } from "@/integrations/supabase/client"` keeps compiling.

import { db, auth } from '@/lib/firebase';
import { collection, doc, setDoc, getDoc, getDocs, updateDoc, deleteDoc, query, where, orderBy, limit as limitN, WhereFilterOp } from 'firebase/firestore';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut as firebaseSignOut, onAuthStateChanged, updateProfile, sendPasswordResetEmail } from 'firebase/auth';

type AnyObj = Record<string, any>;

type Filter = { col: string; op: string; val: any };

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  return new Error(JSON.stringify(errInfo));
}

class FirebaseQueryBuilder<T = any> implements PromiseLike<{ data: T | null; error: any }> {
  private filters: Filter[] = [];
  private orderCol?: string;
  private orderAsc = true;
  private limitCount?: number;
  private mode: 'select' | 'insert' | 'update' | 'delete' | 'upsert' = 'select';
  private payload: any = null;
  private wantSingle = false;
  private wantMaybeSingle = false;

  constructor(private table: string) {}

  select(_cols?: string) { return this; }
  eq(col: string, val: any) { this.filters.push({ col, op: '==', val }); return this; }
  neq(col: string, val: any) { this.filters.push({ col, op: '!=', val }); return this; }
  in(col: string, val: any[]) { this.filters.push({ col, op: 'in', val }); return this; }
  gte(col: string, val: any) { this.filters.push({ col, op: '>=', val }); return this; }
  lte(col: string, val: any) { this.filters.push({ col, op: '<=', val }); return this; }

  order(col: string, opts?: { ascending?: boolean }) {
    this.orderCol = col;
    this.orderAsc = opts?.ascending !== false;
    return this;
  }

  limit(n: number) { this.limitCount = n; return this; }
  single() { this.wantSingle = true; return this; }
  maybeSingle() { this.wantMaybeSingle = true; return this; }

  insert(row: any | any[]) { this.mode = 'insert'; this.payload = row; return this; }
  update(row: any) { this.mode = 'update'; this.payload = row; return this; }
  delete() { this.mode = 'delete'; return this; }
  upsert(row: any | any[]) { this.mode = 'upsert'; this.payload = row; return this; }

  private async fetchRows() {
    const collRef = collection(db, this.table);
    let q = query(collRef);
    for (const f of this.filters) {
      q = query(q, where(f.col, f.op as WhereFilterOp, f.val));
    }
    if (this.orderCol) {
      q = query(q, orderBy(this.orderCol, this.orderAsc ? 'asc' : 'desc'));
    }
    if (this.limitCount != null) {
      q = query(q, limitN(this.limitCount));
    }
    const snapshot = await getDocs(q);
    return snapshot.docs.map(d => d.data());
  }

  private async run(): Promise<{ data: any; error: any }> {
    try {
      if (this.mode === 'select') {
        const rows = await this.fetchRows();
        if (this.wantSingle) return { data: rows[0] ?? null, error: rows.length === 1 ? null : (rows.length === 0 ? { message: 'No rows' } : { message: 'Multiple rows' }) };
        if (this.wantMaybeSingle) return { data: rows[0] ?? null, error: null };
        return { data: rows, error: null };
      }

      if (this.mode === 'insert' || this.mode === 'upsert') {
        const rows = Array.isArray(this.payload) ? this.payload : [this.payload];
        const saved = [];
        for (const r of rows) {
          const id = r.id || crypto.randomUUID();
          const withTs = { ...r, id, created_at: r.created_at || new Date().toISOString(), updated_at: new Date().toISOString() };
          await setDoc(doc(db, this.table, id), withTs);
          saved.push(withTs);
        }
        return { data: this.wantSingle ? saved[0] : saved, error: null };
      }

      if (this.mode === 'update') {
        const rowsToUpdate = await this.fetchRows();
        const saved = [];
        for (const r of rowsToUpdate) {
          const updated = { ...r, ...this.payload, updated_at: new Date().toISOString() };
          await updateDoc(doc(db, this.table, r.id), updated);
          saved.push(updated);
        }
        return { data: this.wantSingle ? saved[0] ?? null : saved, error: null };
      }

      if (this.mode === 'delete') {
        const rowsToDelete = await this.fetchRows();
        for (const r of rowsToDelete) {
          await deleteDoc(doc(db, this.table, r.id));
        }
        return { data: rowsToDelete, error: null };
      }

      return { data: null, error: { message: 'Unknown mode' } };
    } catch (e: any) {
      const opType = this.mode === 'select' ? OperationType.GET : (this.mode === 'delete' ? OperationType.DELETE : OperationType.WRITE);
      const err = handleFirestoreError(e, opType, this.table);
      return { data: null, error: { message: err.message } };
    }
  }

  then<R1 = { data: any; error: any }, R2 = never>(
    onfulfilled?: ((value: { data: any; error: any }) => R1 | PromiseLike<R1>) | null,
    onrejected?: ((reason: any) => R2 | PromiseLike<R2>) | null,
  ): PromiseLike<R1 | R2> {
    return this.run().then(onfulfilled as any, onrejected as any);
  }
}

export const supabase = {
  from: (table: string) => new FirebaseQueryBuilder(table),

  auth: {
    async getSession() {
      const user = auth.currentUser;
      return { data: { session: user ? { user } : null }, error: null };
    },
    async getUser() {
      const user = auth.currentUser;
      return { data: { user }, error: user ? null : { message: 'not authenticated' } };
    },
    onAuthStateChange(cb: (event: string, session: any) => void) {
      const unsubscribe = onAuthStateChanged(auth, (user) => {
        if (user) {
          cb('SIGNED_IN', { user });
        } else {
          cb('SIGNED_OUT', null);
        }
      });
      return { data: { subscription: { unsubscribe } } };
    },
    async signInWithPassword({ email, password }: { email: string; password: string }) {
      try {
        const userCred = await signInWithEmailAndPassword(auth, email, password);
        return { data: { session: { user: userCred.user }, user: userCred.user }, error: null };
      } catch (error: any) {
        return { data: null, error };
      }
    },
    async signUp({ email, password, options }: { email: string; password: string; options?: { data?: AnyObj } }) {
      try {
        const userCred = await createUserWithEmailAndPassword(auth, email, password);
        if (options?.data?.name) {
          await updateProfile(userCred.user, { displayName: options.data.name });
        }
        return { data: { user: userCred.user, session: { user: userCred.user } }, error: null };
      } catch (error: any) {
        return { data: null, error };
      }
    },
    async signOut() {
      await firebaseSignOut(auth);
      return { error: null };
    },
    async setSession() {
      return { data: null, error: null };
    },
    async resetPasswordForEmail(email: string) {
      try {
        await sendPasswordResetEmail(auth, email);
        return { data: {}, error: null };
      } catch (error: any) {
        return { data: null, error };
      }
    },
    admin: {
      async listUsers() {
        return { data: { users: [] }, error: null }; // Not accessible client-side generally
      },
    },
  },

  functions: {
    async invoke() { return { data: null, error: { message: 'Edge functions are disabled.' } }; },
  },

  channel() {
    return {
      on() { return this; },
      subscribe() { return this; },
      unsubscribe() { return Promise.resolve('ok'); },
    };
  },
  removeChannel() { return Promise.resolve('ok'); },
};

export default supabase;
