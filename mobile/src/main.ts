// SPDX-License-Identifier: GPL-3.0-or-later
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/plus-jakarta-sans/800.css';
import '@fontsource/amiri/arabic-400.css';
import './gaya.css';
import './peta/gaya-layar-peta.css';
import { Gerbang } from './akun/gerbang';
import { Aplikasi } from './aplikasi';

// Gerbang dulu (pembaruan, masuk/daftar, profil), baru aplikasi.
const { baruMasuk } = await new Gerbang(document.body).jalankan();
new Aplikasi(document.getElementById('app')!, { baruMasuk, sudahCekPembaruan: true });
