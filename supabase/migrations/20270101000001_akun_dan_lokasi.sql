-- SPDX-License-Identifier: GPL-3.0-or-later
-- iMove (demo): akun, profil, hubungan orang tua dan anak, lokasi per jam, dan sakelar pendaftaran.
--
-- Prinsip keamanan:
--   * Semua tabel memakai Row Level Security. Kunci publik aplikasi tidak bisa membaca apa pun selain status
--     pendaftaran.
--   * Pengguna hanya melihat dirinya sendiri; orang tua hanya anak yang sudah terhubung (username + kode keluarga);
--     guru hanya siswa di sekolahnya; admin semuanya.
--   * Peran guru dan admin hanya bisa diberikan oleh admin.
--   * Pendaftaran ditutup = pembuatan baris baru di auth.users ditolak oleh database, jadi tertutup untuk email,
--     Google, maupun panggilan API langsung.

create type public.peran as enum ('siswa', 'orangtua', 'guru', 'admin');
create type public.moda as enum ('pejalan', 'sepeda');

-- ---------- Pengaturan (satu baris) ----------
create table public.pengaturan (
  id boolean primary key default true check (id),
  pendaftaran_dibuka boolean not null default true,
  diubah timestamptz not null default now(),
  diubah_oleh uuid references auth.users on delete set null
);
insert into public.pengaturan default values;

-- ---------- Profil ----------
create table public.profil (
  id uuid primary key references auth.users on delete cascade,
  email text,
  nama text check (char_length(nama) between 2 and 80),
  panggilan text check (char_length(panggilan) between 1 and 30),
  username text unique check (username ~ '^[a-z0-9_.]{3,20}$'),
  telepon text check (telepon ~ '^\+?[0-9]{9,15}$'),
  peran public.peran not null default 'siswa',
  sekolah_id text,
  sekolah_nama text,
  sekolah_lat double precision check (sekolah_lat between -90 and 90),
  sekolah_lon double precision check (sekolah_lon between -180 and 180),
  kelas text check (char_length(kelas) <= 20),
  moda public.moda not null default 'pejalan',
  kode_keluarga text not null default upper(substr(md5(gen_random_uuid()::text), 1, 6)),
  selesai boolean not null default false,
  tutorial_selesai boolean not null default false,
  dibuat timestamptz not null default now(),
  diubah timestamptz not null default now()
);
create index profil_sekolah on public.profil (sekolah_id) where peran = 'siswa';

-- Profil yang "selesai" harus lengkap.
alter table public.profil add constraint profil_lengkap check (
  not selesai or (nama is not null and panggilan is not null and username is not null and telepon is not null
    and (peran <> 'siswa' or (sekolah_id is not null and sekolah_nama is not null)))
);

-- ---------- Hubungan orang tua dan anak ----------
create table public.hubungan (
  orangtua uuid not null references public.profil on delete cascade,
  anak uuid not null references public.profil on delete cascade,
  dibuat timestamptz not null default now(),
  primary key (orangtua, anak),
  check (orangtua <> anak)
);
create index hubungan_anak on public.hubungan (anak);

-- ---------- Lokasi (dikirim aplikasi paling sering sekali per jam saat peta dipakai) ----------
create table public.lokasi (
  id bigint generated always as identity primary key,
  pengguna uuid not null default auth.uid() references public.profil on delete cascade,
  lat double precision not null check (lat between -11.5 and 6.5),
  lon double precision not null check (lon between 94 and 141.5),
  akurasi real check (akurasi >= 0),
  diambil timestamptz not null,
  diterima timestamptz not null default now(),
  check (diambil <= diterima + interval '5 minutes' and diambil > diterima - interval '30 days')
);
create index lokasi_pengguna_waktu on public.lokasi (pengguna, diambil desc);

-- ---------- Fungsi pembantu (security definer: dipakai di dalam aturan RLS tanpa rekursi) ----------
create function public.peran_saya() returns public.peran
language sql stable security definer set search_path = '' as $$
  select peran from public.profil where id = (select auth.uid())
$$;

create function public.saya_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select peran = 'admin' from public.profil where id = (select auth.uid())), false)
$$;

create function public.boleh_lihat(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select target = (select auth.uid())
    or public.saya_admin()
    or exists (select 1 from public.hubungan h where h.orangtua = (select auth.uid()) and h.anak = target)
    or exists (select 1 from public.hubungan h where h.anak = (select auth.uid()) and h.orangtua = target)
    or exists (
      select 1 from public.profil saya join public.profil s on s.id = target
      where saya.id = (select auth.uid()) and saya.peran = 'guru' and s.peran = 'siswa'
        and saya.sekolah_id is not null and s.sekolah_id = saya.sekolah_id
    )
$$;

-- ---------- Pendaftaran: tolak pengguna baru bila ditutup, lalu buat profil kosong ----------
create function public.cek_pendaftaran() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not (select pendaftaran_dibuka from public.pengaturan) then
    raise exception 'PENDAFTARAN_DITUTUP' using errcode = 'P0001';
  end if;
  return new;
end $$;

create trigger cek_pendaftaran before insert on auth.users
  for each row execute function public.cek_pendaftaran();

create function public.buat_profil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profil (id, email, nama)
  values (new.id, new.email, nullif(left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 80), ''))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger buat_profil after insert on auth.users
  for each row execute function public.buat_profil();

-- ---------- Penjaga kolom profil ----------
create function public.jaga_profil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.diubah := now();
  new.id := old.id;
  new.email := old.email;
  new.dibuat := old.dibuat;
  if new.username is not null then new.username := lower(new.username); end if;
  if not public.saya_admin() then
    -- Pengguna biasa hanya boleh memilih siswa atau orang tua, dan tidak bisa mengubah peran guru/admin.
    if old.peran in ('guru', 'admin') then
      new.peran := old.peran;
    elsif new.peran not in ('siswa', 'orangtua') then
      raise exception 'Peran % hanya bisa diberikan oleh admin', new.peran;
    end if;
    if coalesce(current_setting('imove.kode_baru', true), '') <> '1' then
      new.kode_keluarga := old.kode_keluarga;
    end if;
  end if;
  return new;
end $$;

create trigger jaga_profil before update on public.profil
  for each row execute function public.jaga_profil();

-- ---------- RPC ----------
create function public.pendaftaran_dibuka() returns boolean
language sql stable security definer set search_path = '' as $$
  select pendaftaran_dibuka from public.pengaturan
$$;

create function public.username_tersedia(u text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.profil where username = lower(u) and id <> (select auth.uid()))
$$;

/** Orang tua menghubungkan anak dengan username dan kode keluarga yang tampil di profil anak. */
create function public.hubungkan_anak(u text, kode text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  a uuid;
begin
  if public.peran_saya() is distinct from 'orangtua' and not public.saya_admin() then
    raise exception 'Hanya akun orang tua yang bisa menghubungkan anak';
  end if;
  select id into a from public.profil
  where username = lower(trim(u)) and kode_keluarga = upper(trim(kode)) and peran = 'siswa';
  if a is null then
    raise exception 'Username atau kode keluarga tidak cocok';
  end if;
  insert into public.hubungan (orangtua, anak) values ((select auth.uid()), a) on conflict do nothing;
  return a;
end $$;

/** Anak bisa membuat kode keluarga baru (kode lama tidak berlaku lagi untuk menghubungkan). */
create function public.kode_keluarga_baru() returns text
language plpgsql security definer set search_path = '' as $$
declare
  k text := upper(substr(md5(gen_random_uuid()::text), 1, 6));
begin
  perform set_config('imove.kode_baru', '1', true);
  update public.profil set kode_keluarga = k where id = (select auth.uid());
  return k;
end $$;

/** Admin membuka atau menutup pendaftaran. */
create function public.atur_pendaftaran(buka boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not public.saya_admin() then raise exception 'Hanya admin'; end if;
  update public.pengaturan set pendaftaran_dibuka = buka, diubah = now(), diubah_oleh = (select auth.uid());
  return buka;
end $$;

/** Lokasi terakhir tiap orang yang boleh dilihat pemanggil (untuk web orang tua, sekolah, dan admin). */
create function public.lokasi_terakhir()
returns table (pengguna uuid, lat double precision, lon double precision, akurasi real, diambil timestamptz)
language sql stable security invoker set search_path = '' as $$
  select distinct on (l.pengguna) l.pengguna, l.lat, l.lon, l.akurasi, l.diambil
  from public.lokasi l
  order by l.pengguna, l.diambil desc
$$;

-- ---------- Row Level Security ----------
alter table public.pengaturan enable row level security;
alter table public.profil enable row level security;
alter table public.hubungan enable row level security;
alter table public.lokasi enable row level security;

create policy "pengaturan dibaca semua" on public.pengaturan for select to anon, authenticated using (true);

create policy "profil dibaca yang berhak" on public.profil for select to authenticated
  using ((select public.boleh_lihat(id)));
create policy "profil diubah pemilik" on public.profil for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "profil diubah admin" on public.profil for update to authenticated
  using ((select public.saya_admin())) with check ((select public.saya_admin()));
create policy "profil dihapus admin" on public.profil for delete to authenticated
  using ((select public.saya_admin()));

create policy "hubungan dibaca pihak terkait" on public.hubungan for select to authenticated
  using (orangtua = (select auth.uid()) or anak = (select auth.uid()) or (select public.saya_admin()));
create policy "hubungan dilepas pihak terkait" on public.hubungan for delete to authenticated
  using (orangtua = (select auth.uid()) or anak = (select auth.uid()) or (select public.saya_admin()));

create policy "lokasi dikirim pemilik" on public.lokasi for insert to authenticated
  with check (pengguna = (select auth.uid()));
create policy "lokasi dibaca yang berhak" on public.lokasi for select to authenticated
  using ((select public.boleh_lihat(pengguna)));
create policy "lokasi dihapus pemilik atau admin" on public.lokasi for delete to authenticated
  using (pengguna = (select auth.uid()) or (select public.saya_admin()));

-- Hak akses: tabel tidak bisa disentuh anon selain pengaturan; fungsi pembantu tidak untuk anon.
revoke all on public.profil, public.hubungan, public.lokasi from anon;
grant select on public.pengaturan to anon;
revoke execute on function public.peran_saya, public.saya_admin, public.boleh_lihat, public.hubungkan_anak,
  public.kode_keluarga_baru, public.atur_pendaftaran, public.lokasi_terakhir, public.username_tersedia from anon, public;
grant execute on function public.peran_saya, public.saya_admin, public.boleh_lihat, public.hubungkan_anak,
  public.kode_keluarga_baru, public.atur_pendaftaran, public.lokasi_terakhir, public.username_tersedia to authenticated;
grant execute on function public.pendaftaran_dibuka to anon, authenticated;
revoke execute on function public.cek_pendaftaran, public.buat_profil, public.jaga_profil from anon, authenticated, public;

-- Web sekolah dan orang tua menerima lokasi baru secara langsung (RLS tetap berlaku).
alter publication supabase_realtime add table public.lokasi;
