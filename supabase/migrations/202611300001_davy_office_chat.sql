-- DAVY AI OFFICE: chat history with user-level access control
create table if not exists public.davy_office_chat (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null check (char_length(content) <= 20000),
  created_at timestamptz not null default now()
);
create index if not exists davy_office_chat_user_created_idx
  on public.davy_office_chat(user_id, created_at desc);
alter table public.davy_office_chat enable row level security;
drop policy if exists "Users can read own DAVY chat" on public.davy_office_chat;
create policy "Users can read own DAVY chat" on public.davy_office_chat
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users can insert own DAVY chat" on public.davy_office_chat;
create policy "Users can insert own DAVY chat" on public.davy_office_chat
  for insert to authenticated with check (auth.uid() = user_id);
