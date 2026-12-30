-- ============================================================================
-- Användningsstatistik – vilka sidor och funktioner i appen som används.
--
-- SÅ KÖR DU DEN
--   1. ai.sql och pt.sql ska redan vara körda.
--   2. Öppna projektet i Supabase → SQL Editor → New query, klistra in hela filen och tryck Run.
--   3. Filen går att köra flera gånger. Den ändrar inga rader som redan finns.
--
-- SÅ SER DU ATT DET GICK BRA
--   Den här raden i en ny query ska ge 1:
--     select count(*) from pg_proc where proname = 'anvandning' and pronamespace = 'public'::regnamespace;
--
-- VAD SOM SPARAS
--   handelse 'anvant', f1 = funktionen, f2 = steget. Högst en rad per funktion, steg, enhet och dag.
--   Bara från den som har sagt ja i appen. pid är ett slumpat id som bara finns på enheten, inte i kontot.
--
-- VEM KAN LÄSA
--   Ingen klient kan läsa tabellen handelser. Konton i tabellen utvecklare får färdiga antal genom anvandning().
--   Den lämnar aldrig ut pid eller enskilda rader.
-- ============================================================================

alter table public.handelser drop constraint if exists handelser_handelse_check;
alter table public.handelser add constraint handelser_handelse_check check (handelse in
  ('rorelsepaus','forslag_bytt','pass','kandes','golv_natt','inte_pa_topp','ai_forslag','anvant'));

create index if not exists handelser_anvant on public.handelser(dag) where handelse = 'anvant';

-- n = antal enheter som gjort steget, igen = de som gjort det minst två olika dagar.
create or replace function public.anvandning(p_dagar integer) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_fran date := (now() at time zone 'Europe/Stockholm')::date - (least(greatest(coalesce(p_dagar, 30), 1), 365) - 1);
begin
  if not public.ar_utvecklare() then raise exception 'inte behörig'; end if;
  return jsonb_build_object(
    'enheter', (select count(distinct pid) from handelser where handelse = 'anvant' and dag >= v_fran),
    'rader', coalesce((
      select jsonb_agg(jsonb_build_object('f', f1, 's', f2, 'n', n, 'igen', igen))
      from (select f1, f2, count(*) as n, count(*) filter (where dagar >= 2) as igen
            from (select f1, f2, pid, count(distinct dag) as dagar from handelser
                  where handelse = 'anvant' and dag >= v_fran and f1 is not null and f2 is not null
                  group by f1, f2, pid) per_enhet
            group by f1, f2) per_steg), '[]'::jsonb));
end $$;
revoke all on function public.anvandning(integer) from public, anon;
grant execute on function public.anvandning(integer) to authenticated;

-- Allt äldre än 12 månader raderas varje natt.
create extension if not exists pg_cron;
select cron.schedule('handelser-rensa', '25 3 * * *', $$
  delete from public.handelser where dag < current_date - interval '12 months';
$$);
