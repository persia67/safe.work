// Local-first adapter that exposes the same API surface as `@supabase/supabase-js`
// but reads/writes from the local IndexedDB-backed store or optional remote server.
// No Firebase dependencies.

import { from } from '@/lib/localDB';
import {
  signUp as localSignUp,
  signIn as localSignIn,
  signOut as localSignOut,
  getSession as localGetSession,
  getUser as localGetUser,
  onAuthChange as localOnAuthChange,
  resetPasswordWithRecoveryCode,
  emergencyResetAdminPassword,
  emergencyResetAdminPassword as adminResetPasswordWithConfirmation,
  regenerateRecoveryCode,
} from '@/lib/localAuth';

type AnyObj = Record<string, any>;

export const supabase = {
  from,

  auth: {
    async getSession() {
      const res = await localGetSession();
      return { data: { session: res?.session ?? null }, error: null };
    },
    async getUser() {
      const res = await localGetUser();
      return { data: { user: res?.user ?? null }, error: null };
    },
    onAuthStateChange(cb: (event: string, session: any) => void) {
      return localOnAuthChange(cb);
    },
    async signInWithPassword({ email, password }: { email: string; password: string }) {
      const res = await localSignIn(email, password);
      if (res.error) {
        return { data: { session: null, user: null }, error: res.error };
      }
      return {
        data: { session: res.session ?? null, user: res.session?.user ?? null },
        error: null,
      };
    },
    async signUp({ email, password, options }: { email: string; password: string; options?: { data?: AnyObj } }) {
      const meta = {
        name: options?.data?.name,
        department: options?.data?.department,
        phone: options?.data?.phone,
        role: options?.data?.role,
        organization_id: options?.data?.organization_id,
      };
      const res = await localSignUp(email, password, meta);
      if (res.error) {
        return { data: { session: null, user: null }, error: res.error };
      }
      return {
        data: { user: res.user ?? null, session: res.session ?? null },
        recoveryCode: res.recoveryCode,
        error: null,
      };
    },
    async signOut() {
      await localSignOut();
      return { error: null };
    },
    async setSession() {
      return { data: { session: null, user: null }, error: null };
    },
    async resetPasswordForEmail(_email: string) {
      return { data: {}, error: null };
    },
    resetPasswordWithRecoveryCode,
    emergencyResetAdminPassword,
    adminResetPasswordWithConfirmation,
    regenerateRecoveryCode,
    admin: {
      async listUsers() {
        return { data: { users: [] }, error: null };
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
