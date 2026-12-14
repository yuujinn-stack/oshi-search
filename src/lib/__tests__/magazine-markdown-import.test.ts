import { describe, expect, test } from 'vitest';
import { markdownToDoc } from '@/lib/magazine/markdown-import';
import type { MzNode } from '@/lib/magazine/content-schema';

let n = 0;
const ids = () => `h-test${String(++n).padStart(4, '0')}`;
const ok = (md: string) => {
  const r = markdownToDoc(md, { newHeadingId: ids });
  if (!r.ok) throw new Error(r.errors.join('\n'));
  return r;
};
const json = (x: unknown) => JSON.stringify(x);

describe('markdownToDoc', () => {
  test('先頭の # はタイトル、## 〜 #### は H2〜H4、##### 以降は H4（警告）、2つ目の # は H2（警告）', () => {
    const r = ok('# タイトル\n\n## 見出し2\n\n### 見出し3\n\n#### 見出し4\n\n###### 小さい\n\n# もう一つ');
    expect(r.title).toBe('タイトル');
    expect(r.doc.content.map((c) => c.attrs?.level)).toEqual([2, 3, 4, 4, 2]);
    expect(r.warnings.some((w) => w.includes('H6'))).toBe(true);
    expect(r.warnings.some((w) => w.includes('2つ目以降'))).toBe(true);
  });

  test('段落・太字・斜体・リンク・区切り線・引用', () => {
    const r = ok('本文 **太字** と *斜体* と [公式](https://example.com/a) と [ガイド](/support-ads)\n\n---\n\n> 引用です');
    const p = r.doc.content[0];
    expect(json(p)).toContain('"marks":[{"type":"bold"}]');
    expect(json(p)).toContain('"marks":[{"type":"italic"}]');
    expect(json(p)).toContain('"href":"https://example.com/a"');
    expect(json(p)).toContain('"href":"/support-ads"');
    expect(r.doc.content[1].type).toBe('horizontalRule');
    expect(r.doc.content[2].type).toBe('blockquote');
    expect(r.warnings).toEqual([]);
  });

  test('箇条書き・番号付きリスト（入れ子・開始番号）', () => {
    const r = ok('- a\n  - a-1\n- b\n\n3. 三\n4. 四');
    expect(r.doc.content[0].type).toBe('bulletList');
    expect(json(r.doc.content[0])).toContain('"type":"bulletList","content":[{"type":"listItem","content":[{"type":"paragraph","content":[{"type":"text","text":"a-1"}]}]}]');
    expect(r.doc.content[1]).toMatchObject({ type: 'orderedList', attrs: { start: 3 } });
  });

  test('表：1行目は見出し行、足りないセルは空で埋める、<br> は改行', () => {
    const r = ok('| 名前 | 特徴 |\n|---|---|\n| A | 速い<br>安い |\n| B |');
    const t = r.doc.content[0] as MzNode;
    expect(t.type).toBe('table');
    expect(t.content![0].content!.map((c) => c.type)).toEqual(['tableHeader', 'tableHeader']);
    expect(t.content![2].content).toHaveLength(2);
    expect(json(t)).toContain('{"type":"hardBreak"}');
  });

  test('危険な入力：HTML・script・javascript: リンク・画像・ASP のリンクは取り込まず、警告を出す', () => {
    const r = ok('<script>alert(1)</script>\n\n[x](javascript:alert(1)) [y](data:text/html,1) <img src=x onerror=alert(1)>\n\n![a](https://evil.example/a.png)\n\n[広告](https://px.a8.net/svt/ejp?a8mat=1)\n\n<!-- メモ -->');
    const s = json(r.doc);
    expect(s).not.toMatch(/script|javascript|onerror|data:text|evil\.example|a8\.net/);
    expect(s).toContain('"text":"x"'); // リンクを外して文字だけ残す
    expect(s).toContain('"text":"広告"');
    expect(r.warnings.length).toBeGreaterThanOrEqual(6);
    expect(r.warnings.every((w) => /^\d+行目: /.test(w))).toBe(true);
  });

  test('コードは通常の文字として取り込み、警告する（消さない）', () => {
    const r = ok('`npm i` を実行\n\n```\nconst a = 1;\n```');
    expect(json(r.doc)).toContain('npm i');
    expect(json(r.doc)).toContain('const a = 1;');
    expect(r.warnings).toHaveLength(2);
  });

  test('参照形式のリンク・段落内の改行', () => {
    const r = ok('[公式][1]\n次の行\n\n[1]: https://example.com/');
    expect(json(r.doc)).toContain('"href":"https://example.com/"');
    expect(json(r.doc)).toContain('{"type":"hardBreak"}');
  });

  test('空・長すぎる入力はエラー', () => {
    expect(markdownToDoc('  ').ok).toBe(false);
    expect(markdownToDoc('a'.repeat(200_001)).ok).toBe(false);
  });

  test('深い入れ子でも検証の上限内で止まる（例外を出さない）', () => {
    const md = Array.from({ length: 40 }, (_, i) => `${'  '.repeat(i)}- x`).join('\n');
    const r = markdownToDoc(md, { newHeadingId: ids });
    expect(typeof r.ok).toBe('boolean');
  });
});
