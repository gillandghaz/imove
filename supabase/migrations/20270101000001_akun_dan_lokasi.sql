-- SPDX-License-Identifier: GPL-3.0-or-later
-- iMove: akun (login Firebase Authentication), profil, hubungan orang tua dan anak, lokasi per jam, dan sakelar
-- pendaftaran. Data di Supabase, login di Firebase: Supabase menerima token Firebase lewat Third-Party Auth.
--
-- Alur akun:
--   1. Aplikasi/web masuk dengan Firebase (email + kata sandi atau Google).
--   2. Aplikasi memanggil fungsi server https://imove-web.vercel.app/api/akun dengan token Firebase. Fungsi itu
--      memberi klaim role=authenticated (wajib agar Supabase menerima token) hanya bila akun sudah pernah disiapkan
--      atau pendaftaran sedang dibuka. Bila pendaftaran ditutup, akun Firebase yang baru langsung dihapus.
--   3. Aplikasi memanggil RPC siapkan_profil() yang membuat baris profil (sekali saja; ditolak bila pendaftaran
--      ditutup dan profil belum ada).
--
-- Prinsip keamanan:
--   * Semua tabel memakai Row Level Security. Kunci publik tidak bisa membaca apa pun selain status pendaftaran.
--   * Id pengguna = uid Firebase (klaim `sub` token), dibaca lewat public.uid().
--   * Pengguna hanya melihat dirinya sendiri; orang tua hanya anak yang terhubung (username + kode keluarga);
--     guru hanya siswa di sekolahnya; admin semuanya. Peran guru dan admin hanya bisa diberikan admin.

create type public.peran as enum ('siswa', 'orangtua', 'guru', 'admin');
create type public.moda as enum ('pejalan', 'sepeda');

/** Uid Firebase pengguna yang sedang memanggil (null bila tanpa token). */
create function public.uid() returns text
language sql stable set search_path = '' as $$
  select nullif(coalesce(auth.jwt() ->> 'sub', ''), '')
$$;

-- ---------- Pengaturan (satu baris) ----------
create table public.pengaturan (
  id boolean primary key default true check (id),
  pendaftaran_dibuka boolean not null default true,
  diubah timestamptz not null default now(),
  diubah_oleh text
);
insert into public.pengaturan default values;

-- ---------- Profil ----------
create table public.profil (
  id text primary key check (char_length(id) between 6 and 128),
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
  diubah timestamptz not null default now(),
  constraint profil_lengkap check (
    not selesai or (nama is not null and panggilan is not null and username is not null and telepon is not null
      and (peran <> 'siswa' or (sekolah_id is not null and sekolah_nama is not null)))
  )
);
create index profil_sekolah on public.profil (sekolah_id) where peran = 'siswa';

-- ---------- Hubungan orang tua dan anak ----------
create table public.hubungan (
  orangtua text not null references public.profil on delete cascade,
  anak text not null references public.profil on delete cascade,
  dibuat timestamptz not null default now(),
  primary key (orangtua, anak),
  check (orangtua <> anak)
);
create index hubungan_anak on public.hubungan (anak);

-- ---------- Lokasi (dikirim aplikasi paling sering sekali per jam saat peta dipakai) ----------
create table public.lokasi (
  id bigint generated always as identity primary key,
  pengguna text not null default public.uid() references public.profil on delete cascade,
  lat double precision not null check (lat between -11.5 and 6.5),
  lon double precision not null check (lon between 94 and 141.5),
  akurasi real check (akurasi >= 0),
  diambil timestamptz not null,
  diterima timestamptz not null default now(),
  check (diambil <= diterima + interval '5 minutes' and diambil > diterima - interval '30 days')
);
create index lokasi_pengguna_waktu on public.lokasi (pengguna, diambil desc);

-- ---------- Fungsi pembantu (security definer: dipakai di aturan RLS tanpa rekursi) ----------
create function public.peran_saya() returns public.peran
language sql stable security definer set search_path = '' as $$
  select peran from public.profil where id = public.uid()
$$;

create function public.saya_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select peran = 'admin' from public.profil where id = public.uid()), false)
$$;

create function public.boleh_lihat(target text) returns boolean
language sql stable security definer set search_path = '' as $$
  select target = public.uid()
    or public.saya_admin()
    or exists (select 1 from public.hubungan h where h.orangtua = public.uid() and h.anak = target)
    or exists (select 1 from public.hubungan h where h.anak = public.uid() and h.orangtua = target)
    or exists (
      select 1 from public.profil saya join public.profil s on s.id = target
      where saya.id = public.uid() and saya.peran = 'guru' and s.peran = 'siswa'
        and saya.sekolah_id is not null and s.sekolah_id = saya.sekolah_id
    )
$$;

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

/** Buat profil akun ini bila belum ada (sekali), lalu kembalikan profilnya. Ditolak bila pendaftaran ditutup. */
create function public.siapkan_profil(nama_awal text default null) returns public.profil
language plpgsql security definer set search_path = '' as $$
declare
  u text := public.uid();
  p public.profil;
begin
  if u is null then raise exception 'Belum masuk'; end if;
  select * into p from public.profil where id = u;
  if found then return p; end if;
  if not (select pendaftaran_dibuka from public.pengaturan) then
    raise exception 'PENDAFTARAN_DITUTUP' using errcode = 'P0001';
  end if;
  insert into public.profil (id, email, nama)
  values (u, nullif(auth.jwt() ->> 'email', ''), nullif(left(trim(coalesce(nama_awal, '')), 80), ''))
  returning * into p;
  return p;
end $$;

create function public.username_tersedia(u text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.profil where username = lower(u) and id is distinct from public.uid())
$$;

/** Orang tua menghubungkan anak dengan username dan kode keluarga yang tampil di profil anak. */
create function public.hubungkan_anak(u text, kode text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  a text;
begin
  if public.peran_saya() is distinct from 'orangtua' and not public.saya_admin() then
    raise exception 'Hanya akun orang tua yang bisa menghubungkan anak';
  end if;
  select id into a from public.profil
  where username = lower(trim(u)) and kode_keluarga = upper(trim(kode)) and peran = 'siswa';
  if a is null then
    raise exception 'Username atau kode keluarga tidak cocok';
  end if;
  insert into public.hubungan (orangtua, anak) values (public.uid(), a) on conflict do nothing;
  return a;
end $$;

/** Anak membuat kode keluarga baru (kode lama tidak berlaku lagi untuk menghubungkan). */
create function public.kode_keluarga_baru() returns text
language plpgsql security definer set search_path = '' as $$
declare
  k text := upper(substr(md5(gen_random_uuid()::text), 1, 6));
begin
  perform set_config('imove.kode_baru', '1', true);
  update public.profil set kode_keluarga = k where id = public.uid();
  return k;
end $$;

/** Admin membuka atau menutup pendaftaran. */
create function public.atur_pendaftaran(buka boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not public.saya_admin() then raise exception 'Hanya admin'; end if;
  update public.pengaturan set pendaftaran_dibuka = buka, diubah = now(), diubah_oleh = public.uid();
  return buka;
end $$;

/** Lokasi terakhir tiap orang yang boleh dilihat pemanggil (web orang tua, sekolah, admin). */
create function public.lokasi_terakhir()
returns table (pengguna text, lat double precision, lon double precision, akurasi real, diambil timestamptz)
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
  using (id = (select public.uid())) with check (id = (select public.uid()));
create policy "profil diubah admin" on public.profil for update to authenticated
  using ((select public.saya_admin())) with check ((select public.saya_admin()));
create policy "profil dihapus admin" on public.profil for delete to authenticated
  using ((select public.saya_admin()));

create policy "hubungan dibaca pihak terkait" on public.hubungan for select to authenticated
  using (orangtua = (select public.uid()) or anak = (select public.uid()) or (select public.saya_admin()));
create policy "hubungan dilepas pihak terkait" on public.hubungan for delete to authenticated
  using (orangtua = (select public.uid()) or anak = (select public.uid()) or (select public.saya_admin()));

create policy "lokasi dikirim pemilik" on public.lokasi for insert to authenticated
  with check (pengguna = (select public.uid()));
create policy "lokasi dibaca yang berhak" on public.lokasi for select to authenticated
  using ((select public.boleh_lihat(pengguna)));
create policy "lokasi dihapus pemilik atau admin" on public.lokasi for delete to authenticated
  using (pengguna = (select public.uid()) or (select public.saya_admin()));

-- ---------- Hak akses ----------
revoke all on public.profil, public.hubungan, public.lokasi from anon;
grant select on public.pengaturan to anon;
revoke execute on function public.peran_saya, public.saya_admin, public.boleh_lihat, public.hubungkan_anak,
  public.kode_keluarga_baru, public.atur_pendaftaran, public.lokasi_terakhir, public.username_tersedia,
  public.siapkan_profil from anon, public;
grant execute on function public.peran_saya, public.saya_admin, public.boleh_lihat, public.hubungkan_anak,
  public.kode_keluarga_baru, public.atur_pendaftaran, public.lokasi_terakhir, public.username_tersedia,
  public.siapkan_profil to authenticated;
grant execute on function public.pendaftaran_dibuka, public.uid to anon, authenticated;
revoke execute on function public.jaga_profil from anon, authenticated, public;

-- Web sekolah dan orang tua menerima lokasi baru secara langsung (RLS tetap berlaku).
alter publication supabase_realtime add table public.lokasi;
