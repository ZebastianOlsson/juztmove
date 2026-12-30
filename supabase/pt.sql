-- ============================================================================
-- PT-sidan och "Tyck till" – sparade PT-texter och feedback om appen.
--
-- SÅ KÖR DU DEN
--   1. Öppna projektet i Supabase → SQL Editor → New query.
--   2. Klistra in hela den här filen och tryck Run.
--   3. Filen går att köra flera gånger. Den rör inga andra tabeller.
--
-- SÅ SER DU ATT DET GICK BRA
--   - Längst ner i resultatet ska det stå "Success".
--   - Den här raden i en ny query ska ge 4:
--       select count(*) from pg_tables where schemaname='public' and tablename in ('pt_texter','feedback','feedback_bild','utvecklare') and rowsecurity;
--
-- VEM SOM ÄR UTVECKLARE (får läsa all feedback och alla sparade PT-texter)
--   Läggs in för hand i SQL Editor, aldrig i en fil i repot:
--       insert into public.utvecklare(user_id) select id from auth.users where email = '...' on conflict do nothing;
--
-- VEM KAN LÄSA OCH SKRIVA VAD (inloggade; anonyma kommer inte åt något)
--   pt_texter      läsa: ägaren och utvecklaren.  skriva: bara egna rader, och bara när användaren valt att spara.  ta bort: ägaren.
--   feedback       läsa: ägaren och utvecklaren.  skriva: bara via skicka_feedback().  ta bort: ägaren.
--                  Rader utan ägare kommer från Kontakt på startsidan (skicka_kontakt, bara serverfunktionen). Utvecklaren läser och tar bort dem.
--   feedback_bild  som feedback. Bilderna försvinner med sin rad.
--   utvecklare     ingen klient. Appen frågar ar_utvecklare() om sig själv.
--   Raderas kontot försvinner allt. Allt äldre än 12 månader raderas varje natt (pg_cron).
-- ============================================================================

create table if not exists public.utvecklare (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.utvecklare enable row level security;
revoke all on public.utvecklare from anon, authenticated;

create or replace function public.ar_utvecklare() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from utvecklare where user_id = auth.uid());
$$;
revoke all on function public.ar_utvecklare() from public, anon;
grant execute on function public.ar_utvecklare() to authenticated;

-- ---------- Sparade PT-texter (eget frivilligt samtycke i appen) ----------
create table if not exists public.pt_texter (
  id      uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  text    text not null check (char_length(text) between 1 and 1000),
  skapad  timestamptz not null default now()
);
create index if not exists pt_texter_anvandare on public.pt_texter(user_id, skapad);
alter table public.pt_texter enable row level security;

drop policy if exists "pt_texter läsa" on public.pt_texter;
drop policy if exists "pt_texter spara" on public.pt_texter;
drop policy if exists "pt_texter ta bort" on public.pt_texter;
create policy "pt_texter läsa" on public.pt_texter for select to authenticated using (user_id = auth.uid() or public.ar_utvecklare());
create policy "pt_texter spara" on public.pt_texter for insert to authenticated with check (user_id = auth.uid());
create policy "pt_texter ta bort" on public.pt_texter for delete to authenticated using (user_id = auth.uid());
revoke all on public.pt_texter from anon, authenticated;
grant select, delete on public.pt_texter to authenticated;
grant insert (text) on public.pt_texter to authenticated;

-- ---------- Feedback om appen ----------
create table if not exists public.feedback (
  id      uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,  -- tom = skickat utan att vara inloggad
  typ     text not null check (typ in ('fel', 'ide')),
  text    text not null check (char_length(text) between 1 and 2000),
  version text not null default '' check (char_length(version) <= 40),
  enhet   text not null default '' check (char_length(enhet) <= 40),
  svar    text not null default '' check (char_length(svar) <= 200),  -- hur man når den som skrev, om den vill ha svar
  skapad  timestamptz not null default now()
);
-- Tabeller som skapades före Kontakt:
alter table public.feedback alter column user_id drop not null;
alter table public.feedback add column if not exists svar text not null default '' check (char_length(svar) <= 200);
create index if not exists feedback_anvandare on public.feedback(user_id, skapad);
alter table public.feedback enable row level security;

create table if not exists public.feedback_bild (
  feedback uuid not null references public.feedback(id) on delete cascade,
  nr       smallint not null check (nr between 1 and 3),
  data     text not null check (char_length(data) <= 700000 and data ~ '^[A-Za-z0-9+/]+={0,2}$'),  -- JPEG som base64
  primary key (feedback, nr)
);
alter table public.feedback_bild enable row level security;

drop policy if exists "feedback läsa" on public.feedback;
drop policy if exists "feedback ta bort" on public.feedback;
drop policy if exists "feedback_bild läsa" on public.feedback_bild;
create policy "feedback läsa" on public.feedback for select to authenticated using (user_id = auth.uid() or public.ar_utvecklare());
create policy "feedback ta bort" on public.feedback for delete to authenticated using (user_id = auth.uid() or (user_id is null and public.ar_utvecklare()));
create policy "feedback_bild läsa" on public.feedback_bild for select to authenticated
  using (exists (select 1 from public.feedback f where f.id = feedback_bild.feedback));
revoke all on public.feedback, public.feedback_bild from anon, authenticated;
grant select, delete on public.feedback to authenticated;
grant select on public.feedback_bild to authenticated;

-- Sparar feedback och bilder i ett steg. Högst 10 per användare och dygn (returnerar null när gränsen är nådd).
drop function if exists public.skicka_feedback(text, text, text, text, text[]);
create or replace function public.skicka_feedback(p_typ text, p_text text, p_version text, p_enhet text, p_bilder text[], p_svar text default '') returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'inte inloggad'; end if;
  if coalesce(array_length(p_bilder, 1), 0) > 3 then raise exception 'högst tre bilder'; end if;
  perform pg_advisory_xact_lock(hashtext('feedback' || auth.uid()::text));
  if (select count(*) from feedback where user_id = auth.uid() and skapad > now() - interval '1 day') >= 10 then return null; end if;
  insert into feedback(user_id, typ, text, version, enhet, svar)
    values (auth.uid(), p_typ, trim(p_text), left(coalesce(p_version, ''), 40), left(coalesce(p_enhet, ''), 40), left(trim(coalesce(p_svar, '')), 200)) returning id into v_id;
  insert into feedback_bild(feedback, nr, data) select v_id, o, b from unnest(coalesce(p_bilder, '{}')) with ordinality as x(b, o);
  return v_id;
end $$;
revoke all on function public.skicka_feedback(text, text, text, text, text[], text) from public, anon;
grant execute on function public.skicka_feedback(text, text, text, text, text[], text) to authenticated;

-- Kontakt utan konto (startsidan och inloggningen). Bara serverfunktionen "feedback" får köra den.
-- Högst 20 per dygn för alla tillsammans, så att ingen kan fylla databasen eller inkorgen (returnerar null när gränsen är nådd).
create or replace function public.skicka_kontakt(p_text text, p_svar text, p_version text, p_enhet text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if char_length(trim(coalesce(p_svar, ''))) < 5 then raise exception 'kontaktuppgift saknas'; end if;
  perform pg_advisory_xact_lock(hashtext('kontakt'));
  if (select count(*) from feedback where user_id is null and skapad > now() - interval '1 day') >= 20 then return null; end if;
  insert into feedback(user_id, typ, text, version, enhet, svar)
    values (null, 'fel', trim(p_text), left(coalesce(p_version, ''), 40), left(coalesce(p_enhet, ''), 40), left(trim(p_svar), 200)) returning id into v_id;
  return v_id;
end $$;
revoke all on function public.skicka_kontakt(text, text, text, text) from public, anon, authenticated;
grant execute on function public.skicka_kontakt(text, text, text, text) to service_role;

-- ---------- Allt äldre än 12 månader raderas varje natt ----------
create extension if not exists pg_cron;
select cron.schedule('pt-rensa', '20 3 * * *', $$
  delete from public.pt_texter where skapad < now() - interval '12 months';
  delete from public.feedback  where skapad < now() - interval '12 months';
$$);
