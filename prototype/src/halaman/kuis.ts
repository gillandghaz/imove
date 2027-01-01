// SPDX-License-Identifier: GPL-3.0-or-later
import { bankSoal, daftarRambu, soalPerPutaran } from '../data';
import { html, mentah, pasang } from '../lib/html';
import { ikon } from '../lib/ikon';
import { simpanan } from '../lib/simpan';
import { buatPutaran, nilai, type SoalPutaran } from '../kuis/logika';
import { gambarRambu } from '../rambu/gambar';

const HURUF = ['A', 'B', 'C', 'D'];

function lampuHasil(predikat: string) {
  const nyala = predikat === 'Lampu hijau' ? 2 : predikat === 'Lampu kuning' ? 1 : 0;
  return mentah(`<div class="lampu-hasil" aria-hidden="true">
    ${['merah', 'kuning', 'hijau'].map((w, i) => `<span class="lensa ${w} ${i === nyala ? 'nyala' : ''}"></span>`).join('')}
  </div>`);
}

export function tampilKuis(wadah: HTMLElement): () => void {
  let soal: SoalPutaran[] = [];
  let jawaban: (number | null)[] = [];
  let ke = 0;

  const awal = () => {
    const k = simpanan.get();
    pasang(
      wadah,
      html`<div class="halaman halaman-kuis">
        <a class="tombol-kembali" href="#/beranda">${ikon('kembali', 20)} Beranda</a>
        <section class="kuis-awal pelat kuning">
          ${lampuHasil('Lampu hijau')}
          <div>
            <h1>Kuis Seru</h1>
            <p>
              ${soalPerPutaran} soal acak tentang menyeberang, rambu, bersepeda, dan naik kendaraan. Setiap jawaban
              langsung dijelaskan.
            </p>
            <p class="kuis-statistik">
              ${
                k.kuisDimainkan
                  ? `Skor terbaikmu ${k.kuisTerbaik} dari ${soalPerPutaran}, sudah main ${k.kuisDimainkan} kali.`
                  : 'Belum pernah main. Coba sekarang!'
              }
            </p>
            <button class="tombol hijau" data-mulai>${ikon('putar', 20)} Mulai kuis</button>
          </div>
        </section>
        <ul role="list" class="kuis-angka">
          <li class="pelat"><strong>${bankSoal.length}</strong><span>soal di bank</span></li>
          <li class="pelat"><strong>${soalPerPutaran}</strong><span>soal per putaran</span></li>
          <li class="pelat"><strong>${k.kuisTerbaik}/${soalPerPutaran}</strong><span>skor terbaik</span></li>
          <li class="pelat"><strong>${k.kuisDimainkan}</strong><span>kali dimainkan</span></li>
        </ul>
        <h2 class="judul-bagian">Pelajari dulu</h2>
        <ul role="list" class="kuis-belajar">
          <li><a class="pelat tautan-belajar" href="#/panduan">${ikon('buku', 20)}<span><strong>Panduan Lalu Lintas</strong><span>Langkah menyeberang, bersepeda, dan naik angkot.</span></span></a></li>
          <li><a class="pelat tautan-belajar" href="#/rambu">${ikon('peringatan', 20)}<span><strong>Kamus Rambu</strong><span>Soal bergambar rambu diambil dari sini.</span></span></a></li>
          <li><a class="pelat tautan-belajar" href="#/edukasi">${ikon('edukasi', 20)}<span><strong>Video edukasi</strong><span>Tonton sebelum mencoba kuis.</span></span></a></li>
        </ul>
      </div>`,
    );
    wadah.querySelector('[data-mulai]')!.addEventListener('click', mulai);
  };

  const mulai = () => {
    soal = buatPutaran(bankSoal, soalPerPutaran);
    jawaban = soal.map(() => null);
    ke = 0;
    tampilSoal();
  };

  const tampilSoal = () => {
    const s = soal[ke]!;
    const dijawab = jawaban[ke];
    const sudah = dijawab !== null && dijawab !== undefined;
    const rambu = s.rambu ? daftarRambu.find((r) => r.id === s.rambu) : undefined;
    pasang(
      wadah,
      html`<div class="halaman halaman-kuis">
        <div class="kuis-kepala">
          <a class="tombol-kembali" href="#/beranda">${ikon('kembali', 20)} Keluar</a>
          <div
            class="kuis-jalur"
            role="progressbar"
            aria-label="Kemajuan kuis"
            aria-valuemin="1"
            aria-valuemax="${soal.length}"
            aria-valuenow="${ke + 1}"
          >
            ${soal.map((_, i) => {
              const j = jawaban[i];
              const st =
                j === null || j === undefined ? (i === ke ? 'kini' : '') : j === soal[i]!.benar ? 'benar' : 'salah';
              return html`<span class="${st}"></span>`;
            })}
          </div>
          <span class="kuis-nomor">Soal ${ke + 1} dari ${soal.length}</span>
        </div>
        <section class="kuis-soal pelat polos" aria-labelledby="tanya">
          ${rambu ? html`<div class="kuis-rambu">${mentah(gambarRambu(rambu, 'pada soal'))}</div>` : ''}
          <h1 id="tanya">${s.tanya}</h1>
          <div class="pilihan" role="group" aria-label="Pilihan jawaban">
            ${s.pilihan.map((p, i) => {
              const kelas = sudah ? (i === s.benar ? 'benar' : i === dijawab ? 'salah' : 'redup') : '';
              return html`<button class="pilihan-tombol ${kelas}" data-jawab="${i}" ${sudah ? 'disabled' : ''}>
                <span class="pilihan-huruf">${HURUF[i]}</span><span>${p}</span>
                ${sudah && i === s.benar ? html`<span class="sr">(jawaban benar)</span>` : ''}
              </button>`;
            })}
          </div>
          <div class="kuis-umpan" aria-live="assertive">
            ${
              sudah
                ? html`<div class="umpan ${dijawab === s.benar ? 'benar' : 'salah'}">
                      <strong>${dijawab === s.benar ? 'Benar!' : `Kurang tepat. Jawabannya ${HURUF[s.benar]}.`}</strong>
                      <p>${s.penjelasan}</p>
                    </div>
                    <button class="tombol gelap" data-lanjut>
                      ${ke + 1 < soal.length ? 'Soal berikutnya' : 'Lihat hasil'} ${ikon('lanjut', 20)}
                    </button>`
                : html`<p class="petunjuk-tombol">Tekan tombol jawaban, atau tekan 1 sampai 4 di keyboard.</p>`
            }
          </div>
        </section>
      </div>`,
    );
    if (sudah) wadah.querySelector<HTMLElement>('[data-lanjut]')?.focus();
    else wadah.querySelector<HTMLElement>('.pilihan-tombol')?.focus({ preventScroll: true });
  };

  const hasil = () => {
    const h = nilai(jawaban, soal);
    const k = simpanan.get();
    const rekor = h.benar > k.kuisTerbaik;
    simpanan.ubah({ kuisTerbaik: Math.max(k.kuisTerbaik, h.benar), kuisDimainkan: k.kuisDimainkan + 1 });
    pasang(
      wadah,
      html`<div class="halaman halaman-kuis">
        <a class="tombol-kembali" href="#/beranda">${ikon('kembali', 20)} Beranda</a>
        <section class="kuis-hasil pelat kuning" aria-labelledby="judul-hasil">
          ${lampuHasil(h.predikat)}
          <div>
            <p class="skor"><strong>${h.benar}</strong>/${h.total}</p>
            <h1 id="judul-hasil">${h.predikat}</h1>
            <p>${h.pesan}${rekor ? ' Ini skor terbaikmu sejauh ini.' : ''}</p>
            <div class="kuis-aksi">
              <button class="tombol hijau" data-ulang>${ikon('ulang', 20)} Main lagi</button>
              <a class="tombol" href="#/panduan">${ikon('buku', 20)} Buka Panduan</a>
            </div>
          </div>
        </section>
        <section class="ulasan">
          <h2>Ulasan jawaban</h2>
          <ol role="list">
            ${soal.map((s, i) => {
              const ok = jawaban[i] === s.benar;
              return html`<li class="ulasan-item ${ok ? 'benar' : 'salah'}">
                <span class="ulasan-tanda"
                  >${ikon(ok ? 'centang' : 'tutup', 18)}<span class="sr">${ok ? 'benar' : 'salah'}</span></span
                >
                <div>
                  <strong>${s.tanya}</strong>
                  <p>Jawaban: ${s.pilihan[s.benar]}. ${s.penjelasan}</p>
                </div>
              </li>`;
            })}
          </ol>
        </section>
      </div>`,
    );
    wadah.querySelector('[data-ulang]')!.addEventListener('click', mulai);
  };

  const jawab = (i: number) => {
    if (jawaban[ke] !== null || i < 0 || i >= (soal[ke]?.pilihan.length ?? 0)) return;
    jawaban[ke] = i;
    tampilSoal();
  };

  wadah.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-jawab],[data-lanjut]');
    if (!el) return;
    if (el.dataset['jawab']) jawab(Number(el.dataset['jawab']));
    else if (ke + 1 < soal.length) {
      ke++;
      tampilSoal();
    } else hasil();
  });

  const tombol = (e: KeyboardEvent) => {
    if (!soal.length || !wadah.querySelector('.kuis-soal') || e.target instanceof HTMLInputElement) return;
    if (/^[1-4]$/.test(e.key)) jawab(Number(e.key) - 1);
  };
  addEventListener('keydown', tombol);
  awal();
  return () => removeEventListener('keydown', tombol);
}
