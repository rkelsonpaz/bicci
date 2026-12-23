import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { INITIAL_STATE } from '../store/initialState';
import type { UserRole } from '../types/bicci';

export interface AuthProfile {
  profileId: string;
  authUserId: string;
  familyId: string;
  familyName: string;
  inviteCode: string;
  role: UserRole;
  displayName: string;
  childIdKey?: string | null;
}

export function normalizeLoginEmail(identifier: string): string {
  const clean = identifier.trim().toLowerCase();
  if (clean.includes('@')) return clean;
  const slug = clean.replace(/[^a-z0-9._-]/g, '');
  return `${slug || 'usuario'}@bicci.app`;
}

export function useAuthSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<AuthProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadProfile = useCallback(async (uid: string): Promise<AuthProfile | null> => {
    if (!supabase) return null;
    const { data: prof, error: profErr } = await supabase
      .from('users_profile')
      .select('id, auth_user_id, family_id, role, display_name, child_id_key')
      .eq('auth_user_id', uid)
      .maybeSingle();

    if (profErr || !prof) return null;

    const { data: fam } = await supabase
      .from('families')
      .select('name, invite_code')
      .eq('id', prof.family_id)
      .maybeSingle();

    const loaded: AuthProfile = {
      profileId: prof.id,
      authUserId: prof.auth_user_id,
      familyId: prof.family_id,
      familyName: fam?.name ?? 'Minha Família',
      inviteCode: fam?.invite_code ?? '',
      role: prof.role as UserRole,
      displayName: prof.display_name,
      childIdKey: prof.child_id_key,
    };
    setProfile(loaded);
    return loaded;
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      if (data.session?.user) {
        await loadProfile(data.session.user.id);
      }
      if (mounted) setLoading(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      if (nextSession?.user) {
        await loadProfile(nextSession.user.id);
      } else {
        setProfile(null);
      }
      setLoading(false);
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const signIn = async (identifier: string, password: string) => {
    if (!supabase) return { ok: false, message: 'Supabase não configurado.' };
    setError(null);
    const email = normalizeLoginEmail(identifier);
    const { data, error: signErr } = await supabase.auth.signInWithPassword({ email, password });
    if (signErr) {
      const msg =
        signErr.message.includes('Invalid login')
          ? 'Usuário/e-mail ou senha incorretos.'
          : signErr.message.includes('Email not confirmed')
            ? 'Confirme seu e-mail antes de entrar (ou desative confirmação no Supabase).'
            : signErr.message;
      setError(msg);
      return { ok: false, message: msg };
    }
    if (data.user) {
      const loaded = await loadProfile(data.user.id);
      if (!loaded) {
        const msg = 'Conta autenticada, mas sem família vinculada. Use "Entrar com Código" ou crie sua família.';
        setError(msg);
        return { ok: false, message: msg };
      }
    }
    return { ok: true };
  };

  const registerParentFamily = async (params: {
    familyName: string;
    displayName: string;
    identifier: string;
    password: string;
  }) => {
    if (!supabase) return { ok: false, message: 'Supabase não configurado.' };
    setError(null);
    const email = normalizeLoginEmail(params.identifier);

    const { data: authData, error: signUpErr } = await supabase.auth.signUp({
      email,
      password: params.password,
      options: { data: { display_name: params.displayName, role: 'parent' } },
    });

    if (signUpErr) {
      setError(signUpErr.message);
      return { ok: false, message: signUpErr.message };
    }

    if (!authData.session) {
      const msg = 'Conta criada! Verifique seu e-mail para confirmar o cadastro e depois faça login.';
      setError(msg);
      return { ok: false, message: msg };
    }

    const initialState = {
      ...INITIAL_STATE,
      parents: INITIAL_STATE.parents.map((p, idx) =>
        idx === 0 ? { ...p, displayName: params.displayName.trim() || p.displayName } : p
      ),
    };

    const { error: rpcErr } = await supabase.rpc('create_family_and_profile', {
      p_family_name: params.familyName,
      p_display_name: params.displayName,
      p_initial_state: initialState,
    });

    if (rpcErr) {
      setError(rpcErr.message);
      return { ok: false, message: rpcErr.message };
    }

    if (authData.user) {
      await loadProfile(authData.user.id);
    }
    return { ok: true };
  };

  const joinFamilyWithCode = async (params: {
    inviteCode: string;
    role: UserRole;
    displayName: string;
    identifier: string;
    password: string;
  }) => {
    if (!supabase) return { ok: false, message: 'Supabase não configurado.' };
    setError(null);
    const email = normalizeLoginEmail(params.identifier);

    const { data: authData, error: signUpErr } = await supabase.auth.signUp({
      email,
      password: params.password,
      options: { data: { display_name: params.displayName, role: params.role } },
    });

    if (signUpErr) {
      setError(signUpErr.message);
      return { ok: false, message: signUpErr.message };
    }

    if (!authData.session) {
      const msg = 'Conta criada! Verifique seu e-mail para confirmar e depois faça login.';
      setError(msg);
      return { ok: false, message: msg };
    }

    const { error: rpcErr } = await supabase.rpc('join_family_by_code', {
      p_invite_code: params.inviteCode.trim().toUpperCase(),
      p_role: params.role,
      p_display_name: params.displayName,
      p_child_id_key: null,
    });

    if (rpcErr) {
      setError(rpcErr.message);
      return { ok: false, message: rpcErr.message };
    }

    if (authData.user) {
      await loadProfile(authData.user.id);
    }
    return { ok: true };
  };

  const signOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setProfile(null);
    setSession(null);
  };

  return {
    session,
    profile,
    loading,
    error,
    setError,
    signIn,
    registerParentFamily,
    joinFamilyWithCode,
    signOut,
  };
}
