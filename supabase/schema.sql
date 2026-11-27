-- WIRO SPORT OUTDOOR - skema Supabase
-- Jalankan seluruh isi file ini sekali di: Supabase Dashboard > SQL Editor > New query > Run.

begin;

-- 1. Daftar admin (hanya akun yang ada di tabel ini yang boleh mengubah data) ------------
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create or replace function public.is_admin()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- 2. Produk -----------------------------------------------------------------------------
create table if not exists public.products (
  id             bigint generated always as identity primary key,
  name           text    not null check (char_length(name) between 1 and 200),
  category       text    not null,
  price          bigint  not null check (price >= 0),
  original_price bigint  check (original_price is null or original_price >= 0),
  image          text,
  description    text,
  stock          text    not null default 'Ready',
  created_at     timestamptz not null default now()
);
create index if not exists products_category_idx on public.products (category);

-- 3. Pengaturan toko (satu baris) --------------------------------------------------------
create table if not exists public.settings (
  id   int primary key check (id = 1),
  data jsonb not null default '{}'::jsonb
);
insert into public.settings (id, data) values (1, '{}'::jsonb) on conflict (id) do nothing;

-- 4. Aturan keamanan (RLS): semua orang boleh membaca, hanya admin boleh mengubah ---------
alter table public.admins   enable row level security;
alter table public.products enable row level security;
alter table public.settings enable row level security;

-- Hak Data API diberikan secara eksplisit. RLS tetap memeriksa setiap akses.
revoke all on table public.products, public.settings, public.admins from anon, authenticated;
grant select on table public.products, public.settings to anon, authenticated;
grant insert, update, delete on table public.products, public.settings to authenticated;
grant select on table public.admins to authenticated;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

drop policy if exists "products_read"  on public.products;
drop policy if exists "products_write" on public.products;
create policy "products_read"  on public.products for select using (true);
create policy "products_write" on public.products for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "settings_read"  on public.settings;
drop policy if exists "settings_write" on public.settings;
create policy "settings_read"  on public.settings for select using (true);
create policy "settings_write" on public.settings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admins_self" on public.admins;
create policy "admins_self" on public.admins for select to authenticated using (user_id = auth.uid());

-- 5. Penyimpanan foto produk ---------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

drop policy if exists "images_read"   on storage.objects;
drop policy if exists "images_insert" on storage.objects;
drop policy if exists "images_update" on storage.objects;
drop policy if exists "images_delete" on storage.objects;
create policy "images_read"   on storage.objects for select using (bucket_id = 'product-images');
create policy "images_insert" on storage.objects for insert to authenticated with check (bucket_id = 'product-images' and public.is_admin());
create policy "images_update" on storage.objects for update to authenticated using (bucket_id = 'product-images' and public.is_admin());
create policy "images_delete" on storage.objects for delete to authenticated using (bucket_id = 'product-images' and public.is_admin());

commit;

-- 6. SETELAH membuat akun admin di Authentication > Users, jalankan ini (ganti emailnya):
--    insert into public.admins (user_id)
--    select id from auth.users where email = 'EMAIL_ADMIN_ANDA@contoh.com';
