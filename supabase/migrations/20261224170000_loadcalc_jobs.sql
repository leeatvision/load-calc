-- Saved load calculations, by builder and job (Lee, 2026-12-24).
--
-- Builders and jobs are the takeoff app's list (takeoff.builders, takeoff.drive_jobs): the folders in the company's
-- builders folder on Drive, sent by the Drive script every 15 minutes. A job added or renamed here goes through the
-- same queue as the takeoff app's, so the script makes or renames its Drive folder within 5 minutes. Nothing in the
-- takeoff schema is changed; these functions check the load calc's own list of people instead of the takeoff app's.
--
-- A job can hold several calcs ("As designed", "With 2nd EV"). Every save adds a version holding the calculator's
-- whole input as JSON, so new kinds of equipment need no change here. Nothing is ever deleted: a calc can be
-- taken off the list and put back.
--
-- The page signs in with the same email and 6-digit PIN as the company's other apps (Supabase function pin-auth).
-- Tables are read through row security; every change goes through the functions below.

create table public.loadcalc_allowed_emails (
  email text primary key check (email = lower(trim(email)) and email like '%@%'),
  added_at timestamptz not null default now()
);
-- Starts with the takeoff app's people; after this the two lists are kept separately.
insert into public.loadcalc_allowed_emails (email) select lower(email) from takeoff.allowed_emails on conflict do nothing;

create function public.loadcalc_is_allowed() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.loadcalc_allowed_emails where email = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

create function public.loadcalc_me() returns text
language sql stable set search_path = '' as $$ select lower(coalesce(auth.jwt() ->> 'email', '')); $$;

create table public.loadcalc_calcs (
  id uuid primary key default gen_random_uuid(),
  drive_job_id uuid not null references takeoff.drive_jobs (id),
  name text not null check (name = trim(name) and length(name) between 1 and 120),
  latest_version uuid,
  versions integer not null default 0,
  summary jsonb not null default '{}'::jsonb,          -- the latest save's result, for the list
  created_by text not null default '',
  created_at timestamptz not null default now(),
  saved_by text,
  saved_at timestamptz,
  removed boolean not null default false,
  changed_by text,
  changed_at timestamptz
);
create index loadcalc_calcs_job on public.loadcalc_calcs (drive_job_id);

create table public.loadcalc_versions (
  id uuid primary key default gen_random_uuid(),
  calc_id uuid not null references public.loadcalc_calcs (id),
  saved_at timestamptz not null default now(),
  saved_by text not null default '',
  state jsonb not null check (jsonb_typeof(state) = 'object' and pg_column_size(state) < 1000000),
  summary jsonb not null default '{}'::jsonb,
  note text check (note is null or length(note) <= 500)
);
alter table public.loadcalc_calcs
  add constraint loadcalc_calcs_latest foreign key (latest_version) references public.loadcalc_versions (id);
create index loadcalc_versions_calc on public.loadcalc_versions (calc_id, saved_at desc);

alter table public.loadcalc_allowed_emails enable row level security;
alter table public.loadcalc_calcs enable row level security;
alter table public.loadcalc_versions enable row level security;
create policy "listed people read the list" on public.loadcalc_allowed_emails for select to authenticated using (public.loadcalc_is_allowed());
create policy "listed people read calcs" on public.loadcalc_calcs for select to authenticated using (public.loadcalc_is_allowed());
create policy "listed people read versions" on public.loadcalc_versions for select to authenticated using (public.loadcalc_is_allowed());
revoke all on public.loadcalc_allowed_emails, public.loadcalc_calcs, public.loadcalc_versions from anon, authenticated;
grant select on public.loadcalc_allowed_emails, public.loadcalc_calcs, public.loadcalc_versions to authenticated;

-- ---------- builders and jobs (the takeoff app's Drive list) ----------

create function public.loadcalc_check() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.loadcalc_is_allowed() then raise exception 'This account isn''t on the load calc''s list.' using errcode = '42501'; end if;
end $$;

create function public.loadcalc_job_json(j takeoff.drive_jobs) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', j.id, 'builder', j.builder, 'name', j.name, 'active', j.active,
    'drive_folder_id', j.drive_folder_id, 'drive_todo', j.drive_todo, 'drive_error', j.drive_error);
$$;

-- Builders still in Drive, A to Z.
create function public.loadcalc_builders() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.loadcalc_check();
  return coalesce((select jsonb_agg(name order by lower(name)) from takeoff.builders where active is not false), '[]'::jsonb);
end $$;

-- One builder's jobs, A to Z. A job no longer in Drive is left out unless p_keep names it (a calc still points at it).
create function public.loadcalc_jobs(p_builder text, p_keep uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.loadcalc_check();
  return coalesce((select jsonb_agg(public.loadcalc_job_json(j) order by lower(j.name))
    from takeoff.drive_jobs j where j.builder = p_builder and (j.active or j.id = p_keep)), '[]'::jsonb);
end $$;

-- The same as takeoff.add_drive_job: the Drive script makes the folder within 5 minutes.
create function public.loadcalc_add_job(p_builder text, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n text := takeoff.clean_folder_name(p_name); r takeoff.drive_jobs;
begin
  perform public.loadcalc_check();
  perform 1 from takeoff.builders where name = p_builder and active for update;
  if not found then raise exception 'Pick a builder from the list first.'; end if;
  select * into r from takeoff.drive_jobs where builder = p_builder and active and lower(name) = lower(n)
    order by added_at limit 1;
  if found then return public.loadcalc_job_json(r); end if;
  perform takeoff.check_job_name(p_builder, n, null);
  insert into takeoff.drive_jobs (builder, name, drive_todo, added_by)
    values (p_builder, n, 'create', public.loadcalc_me()) returning * into r;
  return public.loadcalc_job_json(r);
end $$;

-- The same as takeoff.rename_drive_job: the Drive script renames the folder within 5 minutes.
create function public.loadcalc_rename_job(p_id uuid, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n text := takeoff.clean_folder_name(p_name); r takeoff.drive_jobs;
begin
  perform public.loadcalc_check();
  select * into r from takeoff.drive_jobs where id = p_id and active;
  if not found then raise exception 'This job''s folder is no longer in Drive.'; end if;
  perform 1 from takeoff.builders where name = r.builder for update;
  perform takeoff.check_job_name(r.builder, n, p_id);
  update takeoff.drive_jobs set name = n, drive_tries = 0, drive_error = null,
      drive_todo = case when drive_folder_id is null then 'create' else 'rename' end,
      changed_by = public.loadcalc_me(), changed_at = now()
    where id = p_id returning * into r;
  return public.loadcalc_job_json(r);
end $$;

-- ---------- calcs ----------

create function public.loadcalc_calc_json(c public.loadcalc_calcs) returns jsonb
language sql stable security definer set search_path = '' as $$
  select to_jsonb(c) || jsonb_build_object('job', j.name, 'builder', j.builder, 'job_active', j.active)
  from takeoff.drive_jobs j where j.id = c.drive_job_id;
$$;

-- Every calc on the list (or, with p_removed, the ones taken off it), newest save first, with its job and builder.
create function public.loadcalc_list(p_removed boolean default false) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.loadcalc_check();
  return coalesce((select jsonb_agg(public.loadcalc_calc_json(c) order by coalesce(c.saved_at, c.created_at) desc)
    from public.loadcalc_calcs c where c.removed = p_removed), '[]'::jsonb);
end $$;

-- One calc with its latest saved input.
create function public.loadcalc_get(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c public.loadcalc_calcs; v public.loadcalc_versions;
begin
  perform public.loadcalc_check();
  select * into c from public.loadcalc_calcs where id = p_id;
  if not found then raise exception 'This load calc isn''t in the app.'; end if;
  select * into v from public.loadcalc_versions where id = c.latest_version;
  return public.loadcalc_calc_json(c) || jsonb_build_object('state', v.state);
end $$;

-- Saves the calculator's input as a new version. p_calc null makes a new calc on job p_job called p_name.
-- p_base is the version the page opened: if someone saved since, both saves are kept and "conflict" says who.
create function public.loadcalc_save(p_calc uuid, p_job uuid, p_name text, p_state jsonb, p_summary jsonb,
  p_base uuid default null, p_note text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c public.loadcalc_calcs; v public.loadcalc_versions; before public.loadcalc_versions;
  nm text := nullif(trim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')), '');
begin
  perform public.loadcalc_check();
  if p_state is null or jsonb_typeof(p_state) <> 'object' then raise exception 'Nothing to save.'; end if;
  if p_calc is null then
    if p_job is null then raise exception 'Pick the job first.'; end if;
    perform 1 from takeoff.drive_jobs where id = p_job and active;
    if not found then raise exception 'That job''s folder is no longer in Drive. Pick another job.'; end if;
    insert into public.loadcalc_calcs (drive_job_id, name, created_by)
      values (p_job, left(coalesce(nm, 'Load calc'), 120), public.loadcalc_me()) returning * into c;
  else
    select * into c from public.loadcalc_calcs where id = p_calc for update;
    if not found then raise exception 'This load calc isn''t in the app.'; end if;
    if c.latest_version is distinct from p_base and c.latest_version is not null then
      select * into before from public.loadcalc_versions where id = c.latest_version;
    end if;
  end if;
  insert into public.loadcalc_versions (calc_id, saved_by, state, summary, note)
    values (c.id, public.loadcalc_me(), p_state, coalesce(p_summary, '{}'::jsonb), nullif(trim(coalesce(p_note, '')), ''))
    returning * into v;
  update public.loadcalc_calcs set latest_version = v.id, versions = versions + 1, summary = v.summary,
      saved_by = v.saved_by, saved_at = v.saved_at, removed = false
    where id = c.id returning * into c;
  return jsonb_build_object('calc', public.loadcalc_calc_json(c), 'version', v.id, 'saved_at', v.saved_at,
    'conflict', case when before.id is null then null
      else jsonb_build_object('saved_by', before.saved_by, 'saved_at', before.saved_at) end);
end $$;

-- Renames a calc, moves it to another job, or takes it off the list (p_removed true) and back. Never deletes.
create function public.loadcalc_edit(p_id uuid, p_name text default null, p_job uuid default null,
  p_removed boolean default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c public.loadcalc_calcs; nm text := nullif(trim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')), '');
begin
  perform public.loadcalc_check();
  if p_job is not null then
    perform 1 from takeoff.drive_jobs where id = p_job and active;
    if not found then raise exception 'That job''s folder is no longer in Drive. Pick another job.'; end if;
  end if;
  update public.loadcalc_calcs set name = left(coalesce(nm, name), 120), drive_job_id = coalesce(p_job, drive_job_id),
      removed = coalesce(p_removed, removed), changed_by = public.loadcalc_me(), changed_at = now()
    where id = p_id returning * into c;
  if not found then raise exception 'This load calc isn''t in the app.'; end if;
  return public.loadcalc_calc_json(c);
end $$;

-- Only signed-in people can call these, and each checks the list itself.
revoke all on function public.loadcalc_is_allowed(), public.loadcalc_me(), public.loadcalc_check(),
  public.loadcalc_job_json(takeoff.drive_jobs), public.loadcalc_builders(), public.loadcalc_jobs(text, uuid),
  public.loadcalc_add_job(text, text), public.loadcalc_rename_job(uuid, text), public.loadcalc_calc_json(public.loadcalc_calcs),
  public.loadcalc_list(boolean), public.loadcalc_get(uuid), public.loadcalc_save(uuid, uuid, text, jsonb, jsonb, uuid, text),
  public.loadcalc_edit(uuid, text, uuid, boolean) from public, anon;
grant execute on function public.loadcalc_is_allowed(), public.loadcalc_builders(), public.loadcalc_jobs(text, uuid),
  public.loadcalc_add_job(text, text), public.loadcalc_rename_job(uuid, text), public.loadcalc_list(boolean),
  public.loadcalc_get(uuid), public.loadcalc_save(uuid, uuid, text, jsonb, jsonb, uuid, text),
  public.loadcalc_edit(uuid, text, uuid, boolean) to authenticated;
-- Helpers only the functions above use (applied as loadcalc_jobs_helpers_private).
revoke all on function public.loadcalc_me(), public.loadcalc_check(), public.loadcalc_job_json(takeoff.drive_jobs),
  public.loadcalc_calc_json(public.loadcalc_calcs) from authenticated;
