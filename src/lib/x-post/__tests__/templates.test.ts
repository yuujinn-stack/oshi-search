import { describe, expect, it } from 'vitest';
import {
  X_DEFAULT_URL,
  buildXPost,
  cleanProgram,
  countXWeighted,
  parseHashtags,
  parseMultiProgramLines,
  parseSameProgramNames,
  planPosts,
} from '../templates';

describe('buildXPost', () => {
  it('仕様どおりの基本文（タイミング指定なし・テンプレートA）', () => {
    const text = buildXPost({ name: '目黒蓮', program: 'CDTVライブ！ライブ！', templateId: 'A' });
    expect(text).toBe(
      '「CDTVライブ！ライブ！」で目黒蓮が気になった方へ！\n\n' +
        '過去の出演作品や配信先、関連グッズなどをまとめて探せる「推しサーチ」というサイトがあります。\n\n' +
        'これから推しをもっと知りたい方におすすめです！\n\n' +
        X_DEFAULT_URL,
    );
  });

  it('5種類すべて人物名・番組名・URLを含む', () => {
    for (const id of ['A', 'B', 'C', 'D', 'E'] as const) {
      const text = buildXPost({ name: '＝LOVE', program: '有吉ゼミ', templateId: id, url: 'https://oshi-search.jp/groups/equal-love' });
      expect(text).toContain('＝LOVE');
      expect(text).toContain('「有吉ゼミ」');
      expect(text).toContain('https://oshi-search.jp/groups/equal-love');
    }
  });

  it('タイミングで冒頭の表現が変わる', () => {
    const base = { name: '山田涼介', program: 'ミュージックステーション', templateId: 'C' as const };
    expect(buildXPost({ ...base, timing: 'before' })).toMatch(/^「ミュージックステーション」に出演する山田涼介が気になる方へ！/);
    expect(buildXPost({ ...base, timing: 'during' })).toMatch(/^「ミュージックステーション」で今山田涼介が気になっている方へ！/);
    expect(buildXPost({ ...base, timing: 'after' })).toBe(buildXPost(base));
    expect(buildXPost({ ...base, templateId: 'E', timing: 'before' })).toContain('これからファンになる方にも届きますように！');
  });

  it('名前の記号を変換しない（$ パターン・全角記号・半角記号）', () => {
    for (const name of ['M!LK', '$&テスト$1', 'Snow Man', '＝LOVE', '≠ME', 'Hey! Say! JUMP']) {
      expect(buildXPost({ name, program: '番組', templateId: 'A' })).toContain('で' + name + 'が');
    }
  });

  it('ハッシュタグは URL の後ろ', () => {
    const text = buildXPost({ name: 'A', program: 'P', templateId: 'C', hashtags: ['#CDTV', '#目黒蓮'] });
    expect(text.endsWith(X_DEFAULT_URL + '\n\n#CDTV #目黒蓮')).toBe(true);
  });
});

describe('入力の整形', () => {
  it('番組名の外側の「」を1組だけ外す', () => {
    expect(cleanProgram(' 「有吉ゼミ」 ')).toBe('有吉ゼミ');
    expect(cleanProgram('『ドラマ』')).toBe('ドラマ');
    expect(cleanProgram('CDTVライブ！ライブ！')).toBe('CDTVライブ！ライブ！');
  });

  it('ハッシュタグ', () => {
    expect(parseHashtags('CDTV  #目黒蓮、＃SnowMan,CDTV')).toEqual(['#CDTV', '#目黒蓮', '#SnowMan']);
    expect(parseHashtags('  ')).toEqual([]);
  });
});

describe('countXWeighted', () => {
  it('日本語は2、ASCII は1、URL は23', () => {
    expect(countXWeighted('abc')).toBe(3);
    expect(countXWeighted('あいう')).toBe(6);
    expect(countXWeighted('あ\nhttps://oshi-search.jp/person/very-long-slug-here')).toBe(2 + 1 + 23);
  });
});

describe('一括作成', () => {
  it('同一番組：空行・重複を除く', () => {
    const r = parseSameProgramNames('目黒蓮\n\n  目黒蓮 \n山田涼介\n', '「CDTV」');
    expect(r.targets).toEqual([
      { name: '目黒蓮', program: 'CDTV' },
      { name: '山田涼介', program: 'CDTV' },
    ]);
    expect(r.issues).toHaveLength(1);
    expect(r.blankLines).toBe(2);
  });

  it('異なる番組：全角｜・半角|・URL 個別指定・エラー行', () => {
    const r = parseMultiProgramLines(
      [
        '目黒蓮｜CDTVライブ！ライブ！',
        '山田涼介|ミュージックステーション',
        '＝LOVE｜有吉ゼミ｜https://oshi-search.jp/groups/equal-love',
        '目黒蓮｜CDTVライブ！ライブ！',
        '名前だけ',
        '｜番組だけ',
        'X｜Y｜not-a-url',
        '',
      ].join('\n'),
    );
    expect(r.targets).toEqual([
      { name: '目黒蓮', program: 'CDTVライブ！ライブ！' },
      { name: '山田涼介', program: 'ミュージックステーション' },
      { name: '＝LOVE', program: '有吉ゼミ', url: 'https://oshi-search.jp/groups/equal-love' },
    ]);
    expect(r.issues.map((i) => i.line)).toEqual([4, 5, 6, 7]);
  });

  it('テンプレートの選び方', () => {
    const targets = [{ name: 'a', program: 'p' }, { name: 'b', program: 'p', url: 'https://x.example/' }];
    expect(planPosts(targets, 'single', 'D', X_DEFAULT_URL).map((p) => p.templateId)).toEqual(['D', 'D']);
    expect(planPosts(targets, 'rotate', 'A', X_DEFAULT_URL, 4).map((p) => p.templateId)).toEqual(['E', 'A']);
    const all = planPosts(targets, 'all', 'A', X_DEFAULT_URL);
    expect(all).toHaveLength(10);
    expect(all[5].url).toBe('https://x.example/');
    expect(all[0].url).toBe(X_DEFAULT_URL);
  });
});
