// SPDX-License-Identifier: GPL-3.0-or-later
// Template HTML kecil yang aman: semua nilai di-escape, kecuali yang dibungkus `mentah()`.

const TANDA = Symbol('html-mentah');

export interface HtmlMentah {
  readonly [TANDA]: true;
  readonly isi: string;
}

export function mentah(isi: string): HtmlMentah {
  return { [TANDA]: true, isi };
}

function adalahMentah(nilai: unknown): nilai is HtmlMentah {
  return typeof nilai === 'object' && nilai !== null && TANDA in nilai;
}

export function escape(teks: string): string {
  return teks
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

type Nilai = string | number | boolean | null | undefined | HtmlMentah | Nilai[];

function ubah(nilai: Nilai): string {
  // Boolean ditulis apa adanya ("true"/"false") supaya atribut ARIA seperti aria-pressed selalu bernilai valid.
  if (nilai === null || nilai === undefined) return '';
  if (Array.isArray(nilai)) return nilai.map(ubah).join('');
  if (adalahMentah(nilai)) return nilai.isi;
  return escape(String(nilai));
}

/** Tagged template: html`<p>${teks}</p>` menghasilkan HtmlMentah yang aman disisipkan. */
export function html(bagian: TemplateStringsArray, ...nilai: Nilai[]): HtmlMentah {
  let hasil = bagian[0] ?? '';
  nilai.forEach((n, i) => {
    hasil += ubah(n) + (bagian[i + 1] ?? '');
  });
  return mentah(hasil);
}

/** Pasang HtmlMentah ke elemen. */
export function pasang(target: Element, isi: HtmlMentah): void {
  target.innerHTML = isi.isi;
}

export function elemen<T extends Element = HTMLElement>(isi: HtmlMentah): T {
  const t = document.createElement('template');
  t.innerHTML = isi.isi.trim();
  return t.content.firstElementChild as T;
}
