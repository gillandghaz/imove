// SPDX-License-Identifier: GPL-3.0-or-later
// Ikon antarmuka dari Lucide (ISC), diubah menjadi string SVG.

import {
  ArrowLeft,
  Bike,
  BookOpen,
  Check,
  ChevronRight,
  CircleHelp,
  Clock,
  Copy,
  Footprints,
  House,
  Info,
  Layers,
  LocateFixed,
  MapPinned,
  Minus,
  Play,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Phone,
  Trash2,
  TriangleAlert,
  WifiOff,
  X,
  LayoutGrid,
  MonitorPlay,
  ShieldCheck,
  Siren,
  Type,
  Hospital,
  Shield,
  ShoppingBasket,
  Fuel,
  Bus,
  Moon,
  ArrowUp,
  CornerUpLeft,
  CornerUpRight,
  Flag,
  MapPin,
  School,
  ChevronLeft,
  Maximize,
  Route,
  CircleDot,
  Sun,
  ArrowUpDown,
} from 'lucide';
import { mentah, type HtmlMentah } from './html';

type NodeIkon = [string, Record<string, string | number>][];

const DAFTAR = {
  kembali: ArrowLeft,
  sepeda: Bike,
  buku: BookOpen,
  centang: Check,
  lanjut: ChevronRight,
  tanya: CircleHelp,
  jam: Clock,
  salin: Copy,
  pejalan: Footprints,
  beranda: House,
  info: Info,
  lapisan: Layers,
  lokasi: LocateFixed,
  peta: MapPinned,
  kurang: Minus,
  putar: Play,
  tambah: Plus,
  ulang: RotateCcw,
  cari: Search,
  atur: Settings,
  telepon: Phone,
  hapus: Trash2,
  peringatan: TriangleAlert,
  offline: WifiOff,
  tutup: X,
  lainnya: LayoutGrid,
  edukasi: MonitorPlay,
  aman: ShieldCheck,
  darurat: Siren,
  teks: Type,
  kesehatan: Hospital,
  polisi: Shield,
  pasar: ShoppingBasket,
  spbu: Fuel,
  halte: Bus,
  ibadah: Moon,
  lurus: ArrowUp,
  kiri: CornerUpLeft,
  kanan: CornerUpRight,
  tiba: Flag,
  pin: MapPin,
  sekolah: School,
  mundur: ChevronLeft,
  penuh: Maximize,
  rute: Route,
  titik: CircleDot,
  terang: Sun,
  tukar: ArrowUpDown,
} satisfies Record<string, unknown>;

export type NamaIkon = keyof typeof DAFTAR;

export function ikon(nama: NamaIkon, ukuran = 24, kelas = ''): HtmlMentah {
  const isi = (DAFTAR[nama] as unknown as NodeIkon)
    .map(
      ([tag, attr]) =>
        `<${tag} ${Object.entries(attr)
          .map(([k, v]) => `${k}="${v}"`)
          .join(' ')}/>`,
    )
    .join('');
  return mentah(
    `<svg class="ikon ${kelas}" width="${ukuran}" height="${ukuran}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${isi}</svg>`,
  );
}
