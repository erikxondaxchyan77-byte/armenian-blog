-- Run this entire file in Supabase Dashboard -> SQL Editor -> New query.
create extension if not exists pgcrypto;

create table if not exists public.user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin','reader')) default 'reader',
  created_at timestamptz not null default now()
);
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  excerpt text not null default '' check (char_length(excerpt) <= 300),
  content text not null,
  cover_image text,
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  author_name text not null default 'Ընթերցող',
  body text not null check (char_length(body) between 1 and 1500),
  approved boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.likes (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(post_id,user_id)
);
create table if not exists public.notification_subscribers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select exists(select 1 from public.user_roles where user_id = auth.uid() and role = 'admin'); $$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

alter table public.user_roles enable row level security;
alter table public.posts enable row level security;
alter table public.comments enable row level security;
alter table public.likes enable row level security;
alter table public.notification_subscribers enable row level security;

create policy "Users can read own role; admins read all" on public.user_roles for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy "Public can read published posts; admins read all" on public.posts for select to anon, authenticated using (published = true or public.is_admin());
create policy "Admins insert posts" on public.posts for insert to authenticated with check (public.is_admin() and author_id = auth.uid());
create policy "Admins update posts" on public.posts for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Admins delete posts" on public.posts for delete to authenticated using (public.is_admin());
create policy "Public can read approved comments" on public.comments for select to anon, authenticated using (approved = true or public.is_admin() or user_id = auth.uid());
create policy "Signed-in users can comment on published posts" on public.comments for insert to authenticated with check (user_id = auth.uid() and exists(select 1 from public.posts where id = post_id and published = true));
create policy "Admins moderate comments" on public.comments for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Admins or comment author delete" on public.comments for delete to authenticated using (public.is_admin() or user_id = auth.uid());
create policy "Anyone can read like counts" on public.likes for select to anon, authenticated using (true);
create policy "Users add own likes" on public.likes for insert to authenticated with check (user_id = auth.uid());
create policy "Users remove own likes or admin" on public.likes for delete to authenticated using (user_id = auth.uid() or public.is_admin());
create policy "Users manage own notification subscription" on public.notification_subscribers for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy "Users subscribe with own email" on public.notification_subscribers for insert to authenticated with check (user_id = auth.uid() and email = (auth.jwt() ->> 'email'));
create policy "Users unsubscribe own email" on public.notification_subscribers for delete to authenticated using (user_id = auth.uid() or public.is_admin());

grant usage on schema public to anon, authenticated;
grant select on public.posts, public.comments, public.likes to anon, authenticated;
grant insert, update, delete on public.posts to authenticated;
grant insert, update, delete on public.comments to authenticated;
grant insert, delete on public.likes to authenticated;
grant select, insert, delete on public.notification_subscribers to authenticated;
grant select on public.user_roles to authenticated;

create index if not exists posts_published_created_idx on public.posts(published, created_at desc);
create index if not exists comments_post_approved_idx on public.comments(post_id, approved, created_at);
create index if not exists likes_post_idx on public.likes(post_id);
