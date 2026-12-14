import { describe, expect, test } from 'vitest';
import { checkPublishReadiness, newDraftSlug, parseArticleUpdate, parseCategoryInput, slugError } from '@/lib/magazine/article-input';

const IMG = 'https://abc123xyz.public.blob.vercel-storage.com/magazine-dev/2026/12/uuid-1280.webp';
const longText = 'あ'.repeat(150);
const okDoc = {
  type: 'doc',
  content: [
    { type: 'heading', attrs: { level: 2, id: 'h-abcd1' }, content: [{ type: 'text', text: '見出し' }] },
    { type: 'paragraph', content: [{ type: 'text', text: longText }] },
  ],
};
const base = {
  title: '応援広告の申し込み方',
  slug: 'support-ad-how-to',
  categoryId: 1,
  contentJson: okDoc,
  metaDescription: 'あ'.repeat(90),
  seoTitle: null,
  eyecatchUrl: IMG,
  eyecatchAlt: '駅の広告',
};

describe('slug', () => {
  test('形式と予約語', () => {
    expect(slugError('senil-ad-shibuya-2026')).toBeNull();
    for (const ng of ['ab', 'Upper', 'has space', '-lead', 'trail-', 'a--b', '日本語', 'category', 'search', 'a/b', '../x']) {
      expect(slugError(ng), ng).not.toBeNull();
    }
    expect(newDraftSlug()).toMatch(/^draft-[0-9a-f]{10}$/);
  });
});

describe('parseArticleUpdate', () => {
  test('lockVersion は必須', () => {
    expect(parseArticleUpdate({ title: 'x' }).ok).toBe(false);
  });
  test('正常な入力', () => {
    const r = parseArticleUpdate({ lockVersion: 3, title: ' タイトル ', slug: 'ok-slug', contentJson: okDoc, eyecatchUrl: IMG, categoryId: 2, isFeatured: true, bumpContentUpdatedAt: true });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.patch.title).toBe('タイトル');
    expect(r.value.patch.contentText).toContain('見出し');
    expect(r.value.bumpContentUpdatedAt).toBe(true);
  });
  test('仮スラッグはそのまま保存できる', () => {
    expect(parseArticleUpdate({ lockVersion: 1, slug: 'draft-0123456789' }).ok).toBe(true);
  });
  test('不正な値を拒否', () => {
    for (const body of [
      { lockVersion: 1, slug: 'Bad Slug' },
      { lockVersion: 1, eyecatchUrl: 'https://evil.com/a.png' },
      { lockVersion: 1, categoryId: -1 },
      { lockVersion: 1, isFeatured: 'yes' },
      { lockVersion: 1, title: 'x'.repeat(500) },
      { lockVersion: 1, contentJson: { type: 'doc', content: [{ type: 'script' }] } },
    ]) {
      expect(parseArticleUpdate(body).ok, JSON.stringify(body).slice(0, 80)).toBe(false);
    }
  });
});

describe('checkPublishReadiness', () => {
  test('条件を満たせばエラーなし', () => {
    expect(checkPublishReadiness(base).errors).toEqual([]);
  });
  test('仮スラッグ・カテゴリーなし・短い本文・alt なしは公開できない', () => {
    const r = checkPublishReadiness({
      ...base,
      slug: 'draft-0123456789',
      categoryId: null,
      eyecatchAlt: '',
      contentJson: {
        type: 'doc',
        content: [
          { type: 'paragraph', content: [{ type: 'text', text: '短い' }] },
          { type: 'mzImage', attrs: { src: IMG, width: 10, height: 10, alt: '' } },
        ],
      },
    });
    expect(r.errors.length).toBeGreaterThanOrEqual(5);
  });
  test('メタディスクリプション・アイキャッチなしは警告', () => {
    const r = checkPublishReadiness({ ...base, metaDescription: null, eyecatchUrl: null, eyecatchAlt: null });
    expect(r.errors).toEqual([]);
    expect(r.warnings.length).toBe(2);
  });
});

describe('parseCategoryInput', () => {
  test('正常・不正', () => {
    expect(parseCategoryInput({ slug: 'support-ads', name: '応援広告' }).ok).toBe(true);
    expect(parseCategoryInput({ slug: 'support-ads', name: '' }).ok).toBe(false);
    expect(parseCategoryInput({ slug: 'Bad', name: 'x' }).ok).toBe(false);
  });
});
