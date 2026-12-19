create table if not exists public.business_saves (
  user_id uuid not null references auth.users(id) on delete cascade,
  slot_id text not null default 'main' check (char_length(slot_id) between 1 and 40),
  payload jsonb not null,
  revision bigint not null default 1 check (revision > 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, slot_id)
);

create index if not exists business_saves_updated_at_idx
  on public.business_saves (updated_at desc);

alter table public.business_saves enable row level security;

grant select, insert, update, delete on public.business_saves to authenticated;

drop policy if exists "Users can read their own business saves" on public.business_saves;
create policy "Users can read their own business saves"
  on public.business_saves for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create their own business saves" on public.business_saves;
create policy "Users can create their own business saves"
  on public.business_saves for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own business saves" on public.business_saves;
create policy "Users can update their own business saves"
  on public.business_saves for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own business saves" on public.business_saves;
create policy "Users can delete their own business saves"
  on public.business_saves for delete to authenticated
  using ((select auth.uid()) = user_id);

create or replace function public.set_business_save_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists business_saves_set_updated_at on public.business_saves;
create trigger business_saves_set_updated_at
before update on public.business_saves
for each row execute function public.set_business_save_updated_at();