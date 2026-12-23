-- Bicci — Migration 002: Auth, RLS, RPCs de Família e Sincronização Realtime

-- 1. Colunas de convite e estado sincronizado em families
alter table families
  add column if not exists invite_code text unique,
  add column if not exists state_json jsonb,
  add column if not exists updated_at timestamptz not null default now();

-- 2. Vincular perfil do filho à conta dele no state_json (ex: 'c_lucas')
alter table users_profile
  add column if not exists child_id_key text;

-- 3. Função helper segura (evita recursão de RLS)
create or replace function public.get_my_family_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select family_id from public.users_profile where auth_user_id = auth.uid() limit 1;
$$;

-- 4. RPC atômica: Pai/Mãe cria Família + Perfil
create or replace function public.create_family_and_profile(
  p_family_name text,
  p_display_name text,
  p_initial_state jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_family_id uuid;
  v_code text;
  v_profile_id uuid;
begin
  if v_uid is null then
    raise exception 'Usuário não autenticado';
  end if;

  -- Gera código curto amigável: BICCI-XXXX
  v_code := 'BICCI-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 4));

  insert into public.families (name, invite_code, state_json, updated_at)
  values (coalesce(nullif(trim(p_family_name), ''), 'Minha Família'), v_code, p_initial_state, now())
  returning id into v_family_id;

  insert into public.users_profile (auth_user_id, family_id, role, display_name, theme)
  values (v_uid, v_family_id, 'parent', coalesce(nullif(trim(p_display_name), ''), 'Pai / Mãe'), 'florenca')
  returning id into v_profile_id;

  return jsonb_build_object(
    'family_id', v_family_id,
    'invite_code', v_code,
    'profile_id', v_profile_id,
    'role', 'parent'
  );
end;
$$;

-- 5. RPC atômica: Filho ou Cônjuge entra na Família pelo Código
create or replace function public.join_family_by_code(
  p_invite_code text,
  p_role text,
  p_display_name text,
  p_child_id_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_family record;
  v_profile_id uuid;
begin
  if v_uid is null then
    raise exception 'Usuário não autenticado';
  end if;

  if p_role not in ('parent', 'child') then
    raise exception 'Papel inválido';
  end if;

  select id, name, invite_code
  into v_family
  from public.families
  where upper(trim(invite_code)) = upper(trim(p_invite_code))
  limit 1;

  if v_family.id is null then
    raise exception 'Código da família não encontrado';
  end if;

  insert into public.users_profile (auth_user_id, family_id, role, display_name, theme, child_id_key)
  values (
    v_uid,
    v_family.id,
    p_role,
    coalesce(nullif(trim(p_display_name), ''), case when p_role = 'parent' then 'Pai / Mãe' else 'Filho' end),
    'florenca',
    p_child_id_key
  )
  on conflict (auth_user_id) do update
    set family_id = excluded.family_id,
        role = excluded.role,
        display_name = excluded.display_name,
        child_id_key = excluded.child_id_key
  returning id into v_profile_id;

  return jsonb_build_object(
    'family_id', v_family.id,
    'invite_code', v_family.invite_code,
    'profile_id', v_profile_id,
    'role', p_role
  );
end;
$$;

-- 6. Políticas RLS por family_id
drop policy if exists "families_select_own" on public.families;
create policy "families_select_own"
  on public.families for select
  to authenticated
  using (id = public.get_my_family_id());

drop policy if exists "families_update_own" on public.families;
create policy "families_update_own"
  on public.families for update
  to authenticated
  using (id = public.get_my_family_id())
  with check (id = public.get_my_family_id());

drop policy if exists "users_profile_select_own_family" on public.users_profile;
create policy "users_profile_select_own_family"
  on public.users_profile for select
  to authenticated
  using (auth_user_id = auth.uid() or family_id = public.get_my_family_id());

drop policy if exists "users_profile_update_self" on public.users_profile;
create policy "users_profile_update_self"
  on public.users_profile for update
  to authenticated
  using (auth_user_id = auth.uid())
  with check (auth_user_id = auth.uid());

-- 7. Habilitar Realtime na tabela families
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'families'
  ) then
    alter publication supabase_realtime add table public.families;
  end if;
end $$;
