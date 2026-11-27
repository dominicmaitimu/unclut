create table if not exists public.boards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id)
);

alter table public.boards enable row level security;

create policy "Users can read their own boards"
  on public.boards for select using (auth.uid() = user_id);
create policy "Users can create their own boards"
  on public.boards for insert with check (auth.uid() = user_id);
create policy "Users can update their own boards"
  on public.boards for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users can delete their own boards"
  on public.boards for delete using (auth.uid() = user_id);

create table public.mind_clutters (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  board_id uuid not null,
  title text not null,
  content text not null default '',
  original_content text not null default '',
  created_at timestamptz not null,
  updated_at timestamptz not null,
  weight smallint not null default 3 check (weight between 1 and 5),
  status text not null default 'thought',
  status_before_archive text,
  category_id uuid,
  archived boolean not null default false,
  actions jsonb not null default '[]'::jsonb,
  links jsonb not null default '[]'::jsonb,
  notes jsonb not null default '[]'::jsonb,
  map_position jsonb
);

alter table public.mind_clutters add column if not exists board_id uuid;

insert into public.boards (user_id, name)
select users.id, 'Mijn eerste bord'
from auth.users as users
where not exists (
  select 1 from public.boards as boards where boards.user_id = users.id
);

update public.mind_clutters as mind_clutters
set board_id = boards.id
from public.boards as boards
where mind_clutters.board_id is null
  and boards.user_id = mind_clutters.user_id;

alter table public.mind_clutters alter column board_id set not null;
alter table public.mind_clutters
  add constraint mind_clutters_user_board_id_fk
  foreign key (user_id, board_id) references public.boards(user_id, id) on delete cascade;

alter table public.mind_clutters enable row level security;

create policy "Users can read their own mind clutters"
  on public.mind_clutters for select using (auth.uid() = user_id);
create policy "Users can create their own mind clutters"
  on public.mind_clutters for insert with check (
    auth.uid() = user_id and exists (
      select 1 from public.boards where boards.id = board_id and boards.user_id = auth.uid()
    )
  );
create policy "Users can update their own mind clutters"
  on public.mind_clutters for update using (auth.uid() = user_id) with check (
    auth.uid() = user_id and exists (
      select 1 from public.boards where boards.id = board_id and boards.user_id = auth.uid()
    )
  );
create policy "Users can delete their own mind clutters"
  on public.mind_clutters for delete using (auth.uid() = user_id);

alter table public.mind_clutters add column if not exists status_before_archive text;
notify pgrst, 'reload schema';
