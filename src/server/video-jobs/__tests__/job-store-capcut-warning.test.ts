import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseCapcutPaceWarning } from '@/lib/video-capcut-warning';

// CapCut 保存済み音声の速さの警告（2026-12-21 SixTONES ライブDVD・Blu-ray紹介 04-third=0.65 で停止）。
// 警告で止まったジョブを「警告を確認して生成を続ける」と、元ジョブの入力をそのまま複製し、確認した警告を付けたジョブを作る。
// DBへは接続しない（drizzleの呼び出しを最小限の偽物で受ける）。
const state = vi.hoisted(() => ({
  source: null as Record<string, unknown> | null,
  queued: 0,
  inserted: [] as Array<Record<string, unknown>>,
}));

vi.mock('server-only', () => ({}));
vi.mock('@/db/client', () => ({
  db: {
    select: (fields?: unknown) => ({
      from: () => ({
        where: async () => (fields ? [{ queued: state.queued }] : state.source ? [state.source] : []),
      }),
    }),
    insert: () => ({
      values: (row: Record<string, unknown>) => ({
        returning: async () => {
          state.inserted.push(row);
          return [row];
        },
      }),
    }),
  },
}));

/** Worker が実際に返した警告の失敗の原因（oshi-video-maker の formatPaceWarningFailure） */
const WARNING_MESSAGE =
  '【警告】読み上げの速さが他の文と大きく違うパートがあります(04-third 0.65)。台本と音声の内容が合っていない可能性があります(読み上げが台本より長い文: 04-third)。速さの比(中央値=1・0.72未満で警告・字幕の時間で測定) 01-hook 0.86 / 02-first 1.07 / 03-second 1.00 / 04-third 0.65 / 05-fourth 1.06 / 06-cta 0.71(締め・比べない)。字幕と台本の対応付け・音声ファイルには問題がありません。音声の内容が今の台本どおりなら「警告を確認して生成を続ける」で、同じ台本・音声・商品・撮影画面のまま生成できます(別の台本で録った音声なら、今の台本で CapCut 音声を作り直してください) 〔pace-warning:{"v":1,"items":[{"id":"04-third","ratio":0.65}],"captureDir":"out/site/site_live_history/2026-12-20T12-21-55-969Z"}〕';

const SOURCE_ID = '3df517f8-d47e-4df7-802b-c769c7beafe2';
const INPUT = {
  version: 1,
  siteSelection: { kind: 'group', name: 'SixTONES' },
  siteTarget: { kind: 'group', name: 'SixTONES', liveHistory: { picks: [{ id: 'p1', purchaseRecheckedAt: '2026-12-20T12:21:44.597Z' }] } },
  segments: [{ id: '01-hook' }],
  lines: [{ id: '01-hook', text: '最近SixTONESを好きになった人へ。', kana: 'さいきんすとーんずを…' }],
  productManifest: { templateId: 'site_live_history', items: [{ id: 'p1', title: 'TrackONE -IMPACT-', category: 'live' }] },
  audio: { sourceJobId: '47587cb4-e649-463f-8892-362e2dc29a83', wavUrl: 'https://x.public.blob.vercel-storage.com/video-jobs/47587cb4-e649-463f-8892-362e2dc29a83/capcut-a.wav', srtUrl: 'https://x.public.blob.vercel-storage.com/video-jobs/47587cb4-e649-463f-8892-362e2dc29a83/capcut-a.srt' },
  snsOutput: { targets: ['instagram', 'tiktok'] },
};

function failedJob(over: Record<string, unknown> = {}) {
  return {
    id: SOURCE_ID,
    status: 'failed',
    personName: 'SixTONES',
    personSlug: 'p-00dc02496f62',
    templateId: 'site_live_history',
    templateVersion: 2,
    narrationMode: 'capcut',
    templateInput: INPUT,
    errorStep: 'STEP3: CapCut音声と台本の対応付け',
    errorMessage: WARNING_MESSAGE,
    ...over,
  };
}

beforeEach(() => {
  state.source = failedJob();
  state.queued = 0;
  state.inserted = [];
});

describe('parseCapcutPaceWarning', () => {
  it('Worker の警告の印から、対象パート・速さの比・撮影データの場所を読む', () => {
    const w = parseCapcutPaceWarning(WARNING_MESSAGE);
    expect(w).not.toBeNull();
    expect(w!.items).toEqual([{ id: '04-third', ratio: 0.65 }]);
    expect(w!.captureDir).toBe('out/site/site_live_history/2026-12-20T12-21-55-969Z');
    expect(w!.text).toMatch(/^【警告】.*作り直してください\)$/);
    expect(w!.text).not.toMatch(/pace-warning/);
  });

  it('通常のエラー（音声の不足・対応付けの失敗）・印の形が違うものは警告にしない', () => {
    expect(parseCapcutPaceWarning('音声ファイルがありません: /x/narration.wav')).toBeNull();
    expect(parseCapcutPaceWarning('字幕(SRT)と台本の文を安全に対応付けられません')).toBeNull();
    expect(parseCapcutPaceWarning(null)).toBeNull();
    expect(parseCapcutPaceWarning('x 〔pace-warning:{"v":1,"items":[]}〕')).toBeNull();
    expect(parseCapcutPaceWarning('x 〔pace-warning:{"v":1,"items":[{"id":"04-third","ratio":"0.65"}]}〕')).toBeNull();
    expect(parseCapcutPaceWarning('x 〔pace-warning:{broken〕')).toBeNull();
    // 撮影データの場所はこのリポジトリの出力フォルダの形だけ
    expect(parseCapcutPaceWarning('x 〔pace-warning:{"v":1,"items":[{"id":"04-third","ratio":0.65}],"captureDir":"../../etc"}〕')!.captureDir).toBeNull();
  });
});

describe('continueVideoJobAfterWarning', () => {
  it('元ジョブの入力（台本・音声・商品・出力先SNS）をそのまま複製し、確認した警告を付ける（作り直し・再取得はしない）', async () => {
    const { continueVideoJobAfterWarning } = await import('../job-store');
    await continueVideoJobAfterWarning(SOURCE_ID);
    expect(state.inserted).toHaveLength(1);
    const row = state.inserted[0];
    expect(row).toMatchObject({ status: 'queued', retryOfJobId: SOURCE_ID, personName: 'SixTONES', personSlug: 'p-00dc02496f62', templateId: 'site_live_history', templateVersion: 2, narrationMode: 'capcut' });
    const { capcutWarningAck, ...rest } = row.templateInput as Record<string, unknown>;
    expect(rest).toEqual(INPUT);
    expect(capcutWarningAck).toMatchObject({
      version: 1,
      kind: 'narration-pace',
      sourceJobId: SOURCE_ID,
      items: [{ id: '04-third', ratio: 0.65 }],
      captureDir: 'out/site/site_live_history/2026-12-20T12-21-55-969Z',
    });
    // 元ジョブの入力は書き換えない
    expect((state.source!.templateInput as Record<string, unknown>).capcutWarningAck).toBeUndefined();
  });

  it('前に確認した警告が付いたジョブがまた警告で止まった場合は、新しい警告に置き換える', async () => {
    state.source = failedJob({ templateInput: { ...INPUT, capcutWarningAck: { version: 1, kind: 'narration-pace', sourceJobId: SOURCE_ID, items: [{ id: '02-first', ratio: 0.6 }], captureDir: null, acknowledgedAt: 'x' } } });
    const { continueVideoJobAfterWarning } = await import('../job-store');
    await continueVideoJobAfterWarning(SOURCE_ID);
    expect((state.inserted[0].templateInput as { capcutWarningAck: { items: unknown } }).capcutWarningAck.items).toEqual([{ id: '04-third', ratio: 0.65 }]);
  });

  it('警告ではない失敗・完了済み・音声なし・CapCut 音声の付いていないジョブは続けられない', async () => {
    const { continueVideoJobAfterWarning } = await import('../job-store');
    state.source = failedJob({ errorMessage: '音声ファイルに音声がありません(WAVを書き出し直してください)' });
    await expect(continueVideoJobAfterWarning(SOURCE_ID)).rejects.toThrow(/警告で止まっていません/);
    state.source = failedJob({ status: 'completed' });
    await expect(continueVideoJobAfterWarning(SOURCE_ID)).rejects.toThrow(/警告で止まったジョブだけ/);
    state.source = failedJob({ narrationMode: 'none' });
    await expect(continueVideoJobAfterWarning(SOURCE_ID)).rejects.toThrow(/CapCut 音声付き/);
    state.source = failedJob({ templateInput: { ...INPUT, audio: null } });
    await expect(continueVideoJobAfterWarning(SOURCE_ID)).rejects.toThrow(/CapCut 音声付き/);
    state.source = null;
    await expect(continueVideoJobAfterWarning(SOURCE_ID)).rejects.toThrow(/見つかりません/);
    state.source = failedJob();
    state.queued = 50;
    await expect(continueVideoJobAfterWarning(SOURCE_ID)).rejects.toThrow(/待機中のジョブが多すぎます/);
    expect(state.inserted).toHaveLength(0);
  });
});
