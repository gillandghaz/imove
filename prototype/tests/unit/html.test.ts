// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { html, mentah } from '../../src/lib/html';

describe('html', () => {
  it('meng-escape nilai teks', () => {
    expect(html`<p>${'<b>"x"</b>'}</p>`.isi).toBe('<p>&lt;b&gt;&quot;x&quot;&lt;/b&gt;</p>');
  });

  it('menyisipkan HTML mentah dan daftar apa adanya', () => {
    const daftar = ['a', 'b'].map((x) => html`<li>${x}</li>`);
    const isi = html`<ul>${daftar}</ul>${mentah('<hr>')}`;
    expect(isi.isi).toBe('<ul><li>a</li><li>b</li></ul><hr>');
  });

  it('mengabaikan null dan undefined', () => {
    expect(html`${null}${undefined}${0}`.isi).toBe('0');
  });

  it('menulis boolean sebagai teks untuk atribut ARIA', () => {
    expect(html`<button aria-pressed="${false}"></button>`.isi).toBe('<button aria-pressed="false"></button>');
  });
});
