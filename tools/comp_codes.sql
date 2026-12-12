-- Comp codes: one-time codes an admin generates for a chosen certification.
-- A signed-in user redeems a code on their dashboard; it unlocks that
-- certification for that account only and can never be used again.
-- Redemption goes through the existing comp_grants / _apply_comp path, so a
-- redeemed code appears in the admin comp list and can be revoked there.

create table if not exists public.comp_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  cert_number int not null check (cert_number in (1, 2, 3)),
  note text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  redeemed_by uuid references auth.users(id) on delete set null,
  redeemed_at timestamptz,
  grant_id uuid,
  revoked_at timestamptz
);
alter table public.comp_codes enable row level security;
drop policy if exists "Admins see comp codes" on public.comp_codes;
create policy "Admins see comp codes" on public.comp_codes for select to authenticated using (public.is_admin());

create table if not exists public.comp_code_attempts (
  id bigserial primary key,
  user_id uuid not null,
  tried_at timestamptz not null default now(),
  ok boolean not null
);
alter table public.comp_code_attempts enable row level security;

create or replace function public.admin_create_comp_code(p_cert_number int, p_note text default null)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare
  v_alpha text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_raw text; v_code text; b bytea; i int;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'Admin privileges required';
  end if;
  if p_cert_number not in (1, 2, 3) then
    raise exception 'Only CGIPD, CGIIC or CGIMM can be comped. CMGI must be earned.';
  end if;
  loop
    b := gen_random_bytes(12); v_raw := '';
    for i in 0..11 loop v_raw := v_raw || substr(v_alpha, (get_byte(b, i) % 32) + 1, 1); end loop;
    v_code := substr(v_raw, 1, 4) || '-' || substr(v_raw, 5, 4) || '-' || substr(v_raw, 9, 4);
    exit when not exists (select 1 from public.comp_codes where code = v_code);
  end loop;
  insert into public.comp_codes (code, cert_number, note, created_by)
  values (v_code, p_cert_number, nullif(trim(p_note), ''), auth.uid());
  return v_code;
end $$;

create or replace function public.admin_revoke_comp_code(p_code_id uuid)
returns text language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'Admin privileges required';
  end if;
  update public.comp_codes set revoked_at = now()
   where id = p_code_id and redeemed_by is null and revoked_at is null;
  if not found then
    raise exception 'Only an unused code can be cancelled. To remove access from someone who used a code, revoke it in the comp list.';
  end if;
  return 'revoked';
end $$;

create or replace function public.redeem_comp_code(p_code text)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_code text; c public.comp_codes; v_email text; v_name text; v_grant uuid; v_state text;
begin
  if v_uid is null then raise exception 'Please sign in first.'; end if;
  if (select count(*) from public.comp_code_attempts
       where user_id = v_uid and not ok and tried_at > now() - interval '1 hour') >= 10 then
    raise exception 'Too many attempts. Please try again in an hour.';
  end if;

  v_code := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  if length(v_code) = 12 then
    v_code := substr(v_code, 1, 4) || '-' || substr(v_code, 5, 4) || '-' || substr(v_code, 9, 4);
  end if;

  select * into c from public.comp_codes where code = v_code for update;
  if c.id is null or c.revoked_at is not null then
    insert into public.comp_code_attempts (user_id, ok) values (v_uid, false);
    return json_build_object('status', 'invalid');
  end if;
  if c.redeemed_by is not null then
    insert into public.comp_code_attempts (user_id, ok) values (v_uid, false);
    return json_build_object('status', case when c.redeemed_by = v_uid then 'already_yours' else 'used' end,
                             'cert_number', c.cert_number);
  end if;
  if exists (select 1 from public.cert_enrollments where user_id = v_uid and cert_number = c.cert_number) then
    -- They already have it: leave the code unused rather than burn it.
    return json_build_object('status', 'already_enrolled', 'cert_number', c.cert_number);
  end if;

  select lower(email) into v_email from auth.users where id = v_uid;
  select full_name into v_name from public.profiles where id = v_uid;
  insert into public.comp_grants (email, full_name, cert_number, note, granted_by)
  values (v_email, v_name, c.cert_number,
          trim(both ' ' from 'Comp code ' || c.code || coalesce(' - ' || c.note, '')), c.created_by)
  on conflict (lower(email), cert_number) do update
     set note = coalesce(comp_grants.note || ' / ', '') || 'Comp code ' || c.code
  returning id into v_grant;

  v_state := public._apply_comp(v_grant, v_uid);
  update public.comp_codes set redeemed_by = v_uid, redeemed_at = now(), grant_id = v_grant where id = c.id;
  insert into public.comp_code_attempts (user_id, ok) values (v_uid, true);
  return json_build_object('status', v_state, 'cert_number', c.cert_number);
end $$;

revoke all on function public.admin_create_comp_code(int, text) from public, anon;
revoke all on function public.admin_revoke_comp_code(uuid) from public, anon;
revoke all on function public.redeem_comp_code(text) from public, anon;
grant execute on function public.admin_create_comp_code(int, text) to authenticated;
grant execute on function public.admin_revoke_comp_code(uuid) to authenticated;
grant execute on function public.redeem_comp_code(text) to authenticated;

-- Hardening applied with the comp codes (security review):
-- profile rows can only be inserted or updated by the signed-in owner of that
-- row. Signed-out visitors can no longer write to profiles at all. The
-- protect_profile_fields trigger still stops anyone but an admin changing
-- is_admin or user_number.
drop policy if exists "Users insert own profile" on public.profiles;
create policy "Users insert own profile" on public.profiles for insert to authenticated with check (auth.uid() = id);
drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);
