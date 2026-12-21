-- Installation facultative dans un projet de test vide.
-- Les affectations sont faites depuis l'administration, jamais depuis le navigateur.
begin;
create table public.renaissance_members (
  pharmacy uuid not null,
  member uuid not null references auth.users(id),
  can_write boolean not null default false,
  primary key(pharmacy,member)
);
create table public.renaissance_versions (
  pharmacy uuid not null,
  revision integer not null check (revision > 0),
  prior integer,
  author uuid not null default auth.uid() references auth.users(id),
  recorded timestamptz not null default now(),
  payload text not null check (length(payload) between 2 and 5242880 and
    (payload::jsonb->>'format' = 'renaissance' and payload::jsonb->>'version' = '2') is true),
  primary key(pharmacy,revision),
  check ((revision=1 and prior is null) or (revision>1 and prior is not null and prior=revision-1)),
  foreign key(pharmacy,prior) references public.renaissance_versions(pharmacy,revision)
);
alter table public.renaissance_members enable row level security;
alter table public.renaissance_versions enable row level security;
revoke all on public.renaissance_members, public.renaissance_versions from public, anon, authenticated;
grant select on public.renaissance_members,public.renaissance_versions to authenticated;
grant insert(pharmacy, revision, prior, payload) on public.renaissance_versions to authenticated;
create policy own_membership on public.renaissance_members for select to authenticated
 using (member=(select auth.uid()));
create policy read_own on public.renaissance_versions for select to authenticated
 using (exists (select 1 from public.renaissance_members m
 where m.pharmacy=renaissance_versions.pharmacy and m.member=(select auth.uid())));
create policy write_own on public.renaissance_versions for insert to authenticated
 with check (author=(select auth.uid()) and exists (select 1 from public.renaissance_members m
 where m.pharmacy=renaissance_versions.pharmacy and m.member=(select auth.uid()) and m.can_write));
commit;
