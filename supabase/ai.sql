-- ============================================================================
-- AI-hjälp och anonym statistik – tabeller, regler och funktioner.
--
-- SÅ KÖR DU DEN
--   1. Öppna projektet i Supabase → SQL Editor → New query.
--   2. Klistra in hela den här filen och tryck Run.
--   3. Filen går att köra flera gånger. Den rör inte user_docs eller krets-tabellerna.
--
-- SÅ SER DU ATT DET GICK BRA
--   - Längst ner i resultatet ska det stå "Success. No rows returned".
--   - Under Table Editor finns tabellerna ai_anvandning och handelser, båda märkta "RLS enabled".
--   - Under Database → Functions finns ai_ta_kvot och ai_aterbetala.
--   - Kör gärna den här raden i en ny query som kontroll (ska ge 2):
--       select count(*) from pg_tables where schemaname='public' and tablename in ('ai_anvandning','handelser') and rowsecurity;
--
-- VEM KAN LÄSA OCH SKRIVA VAD
--   ai_anvandning  läsa: bara ägaren (sin egen rad, för att visa veckans kvot).
--                  skriva: ingen klient – bara serverfunktionen "ai" via ai_ta_kvot()/ai_aterbetala() (service role).
--   handelser      läsa: ingen klient.  skriva: inloggade får bara lägga till rader.
--                  Ingen kolumn kopplar en rad till ett konto: pid är ett slumpat id som skapas i appen.
--                  Användningsstatistiken (handelse 'anvant') och läsningen av den ligger i statistik.sql, som ska köras efter den här filen.
--                  Bara fasta händelsetyper och korta koder (a–z, 0–9, _) – ingen fritext, inga vikter, inga namn.
-- ============================================================================

-- ---------- Kvot för AI-anrop: en rad per användare och vecka (måndagens datum) ----------
create table if not exists public.ai_anvandning (
  user_id uuid    not null references auth.users(id) on delete cascade,
  vecka   date    not null,
  antal   integer not null default 0 check (antal >= 0),
  primary key (user_id, vecka)
);
alter table public.ai_anvandning enable row level security;

drop policy if exists "ai_anvandning egen rad läsa" on public.ai_anvandning;
create policy "ai_anvandning egen rad läsa" on public.ai_anvandning
  for select to authenticated using (auth.uid() = user_id);

revoke all on public.ai_anvandning from anon, authenticated;
grant select on public.ai_anvandning to authenticated;

-- Tar ett anrop ur veckans kvot. Returnerar antal använda efter anropet, eller null när kvoten är slut.
create or replace function public.ai_ta_kvot(p_user uuid, p_vecka date, p_max integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare n integer;
begin
  insert into public.ai_anvandning as a (user_id, vecka, antal)
  values (p_user, p_vecka, 1)
  on conflict (user_id, vecka) do update set antal = a.antal + 1
    where a.antal < p_max
  returning a.antal into n;
  return n;
end $$;

-- Lämnar tillbaka ett anrop när AI-tjänsten inte gav något användbart svar.
create or replace function public.ai_aterbetala(p_user uuid, p_vecka date)
returns void
language sql
security definer
set search_path = public
as $$
  update public.ai_anvandning set antal = greatest(antal - 1, 0)
  where user_id = p_user and vecka = p_vecka;
$$;

revoke all on function public.ai_ta_kvot(uuid, date, integer) from public, anon, authenticated;
revoke all on function public.ai_aterbetala(uuid, date) from public, anon, authenticated;
grant execute on function public.ai_ta_kvot(uuid, date, integer) to service_role;
grant execute on function public.ai_aterbetala(uuid, date) to service_role;

-- ---------- Anonym händelselogg ----------
create table if not exists public.handelser (
  id       uuid primary key default gen_random_uuid(),
  pid      uuid not null,
  dag      date not null check (dag >= date '2025-01-01'),
  handelse text not null check (handelse in
             ('rorelsepaus','forslag_bytt','pass','kandes','golv_natt','inte_pa_topp','ai_forslag')),
  f1       text check (f1 ~ '^[a-z0-9_]{1,20}$'),
  f2       text check (f2 ~ '^[a-z0-9_]{1,20}$'),
  f3       text check (f3 ~ '^[a-z0-9_]{1,20}$')
);
alter table public.handelser enable row level security;

drop policy if exists "handelser lägga till" on public.handelser;
create policy "handelser lägga till" on public.handelser
  for insert to authenticated with check (true);

revoke all on public.handelser from anon, authenticated;
grant insert on public.handelser to authenticated;
