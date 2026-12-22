import { describe, expect, it, vi } from 'vitest';

// 対象名の判定（DB は使わない純粋関数だけを確かめる）
vi.mock('server-only', () => ({}));
vi.mock('@/db/client', () => ({ db: {} }));

describe('正式名に「/」を含む対象（DISH//）の名前の判定', async () => {
  const { isVideoTargetName, isSlashVideoTargetName, isVideoTargetNameFor, SLASH_NAME_TEMPLATE_IDS } = await import('@/server/video-jobs/sonkamo-target');
  const { personVideoSlug } = await import('@/server/video-jobs/person-slug');

  it('ライブDVD・Blu-ray紹介だけ「/」を許す。ほかのテンプレートは従来どおり拒否', () => {
    expect([...SLASH_NAME_TEMPLATE_IDS]).toEqual(['site_live_history']);
    expect(isVideoTargetName('DISH//')).toBe(false);
    expect(isVideoTargetNameFor('site_live_history', 'DISH//')).toBe(true);
    for (const t of ['site_bf_live', 'site_goods_pick', 'site_person_search', 'oshi-sonkamo-target']) expect(isVideoTargetNameFor(t, 'DISH//')).toBe(false);
    expect(isVideoTargetNameFor('site_live_history', '乃木坂46')).toBe(true);
  });

  it('制御文字・\\・前後の空白・パスの形（/ 始まり・. ..）・長すぎる名前は拒否', () => {
    for (const bad of ['a\\b', '/abc', '../x', 'a/../b', 'a/./b', '//', ' DISH//', 'a\u0000/', 'x'.repeat(101), '']) expect(isSlashVideoTargetName(bad)).toBe(false);
  });

  it('ジョブの識別子（slug）は名前から計算した安全な形式（Worker の dbPersonSlugForName と同じ）', () => {
    expect(personVideoSlug('DISH//')).toBe('p-3a319b483682');
    expect(personVideoSlug('DISH//')).toMatch(/^p-[0-9a-f]{12}$/);
  });
});
