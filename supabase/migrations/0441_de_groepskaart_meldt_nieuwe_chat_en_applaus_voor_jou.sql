-- 0441_de_groepskaart_meldt_nieuwe_chat_en_applaus_voor_jou.sql — de tab Groep krijgt in één aanroep per groep
-- de gezichten, het laatste chatbericht van een ander en het laatste applaus voor mij (QS8-1065, K35).
--
-- ROLLBACK-PAD (alleen een functie):
--   drop function if exists public.groepskaart_signalen(uuid[]);
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- De lijst op de tab Groep telt hoogstens vijftig groepen; een verzoek per kaart zou een N+1 zijn (regel 12).
-- De index `chat_messages_group_created_idx` (group_id, created_at desc) bestaat al.
--
-- ⚠️ **Nooit wie nog niet bezig is** (domeinregel 7, verruiming in 002). De functie geeft alleen dat er iets
--    nieuws te zien is: twee tijdstippen over dingen die de aanroeper ook in de chat ziet, en de leden die de
--    groep toch al toont. Geen aantal, geen persoon bij een tijdstip, en niets over weken of reeksen.
-- ⚠️ Applaus volgt `applaus_melding_voor()`: eigen ontvangen applaus op een goedgekeurde week, zonder wie ik zelf
--    geblokkeerd heb (één richting), en nooit in een teamgroep. Wat "gezien" is, bewaart de app lokaal.

create or replace function public.groepskaart_signalen(p_group_ids uuid[])
returns table (group_id uuid, leden jsonb, laatste_bericht_op timestamptz, laatste_applaus_op timestamptz)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select g.id,
         (select coalesce(jsonb_agg(jsonb_build_object('display_name', l.display_name, 'avatar_url', l.avatar_url)
                                    order by l.joined_at, l.user_id), '[]'::jsonb)
            from (select m.user_id, m.joined_at, p.display_name, p.avatar_url
                    from group_members m
                    join profiles p on p.id = m.user_id
                   where m.group_id = g.id and m.status <> 'inactive'
                   order by m.joined_at, m.user_id
                   limit 5) l),
         (select c.created_at
            from chat_messages c
           where c.group_id = g.id
             and c.sender_id is distinct from (select auth.uid())
           order by c.created_at desc
           limit 1),
         (select a.created_at
            from completion_applause a
            join completions v  on v.id = a.completion_id
            join weekly_goals w on w.id = v.weekly_goal_id
           where a.receiver_id = (select auth.uid())
             and a.group_id = g.id
             and v.superseded_by is null
             and w.status = 'approved'
             and not public.is_teamgroep(a.group_id)
             and not exists (select 1 from user_blocks b
                             where b.blocker_id = a.receiver_id
                               and b.blocked_id = a.giver_id)
           order by a.created_at desc
           limit 1)
  from groups g
  where (select auth.uid()) is not null
    -- Een tweedimensionale array zou de slice omzeilen.
    and coalesce(array_ndims(p_group_ids), 1) = 1
    and g.id = any (p_group_ids[1:50])
    and public.lid_van_levende_groep(g.id);
$$;

revoke all on function public.groepskaart_signalen(uuid[]) from public, anon, authenticated;
grant execute on function public.groepskaart_signalen(uuid[]) to authenticated;
