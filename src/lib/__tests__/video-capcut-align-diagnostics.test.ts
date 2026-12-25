import { describe, expect, it } from 'vitest';
import { alignDiagnosticsOfResult, parseAlignDiagnostics } from '@/lib/video-capcut-align-diagnostics';

// CapCut 音声の対応付けの失敗の確認用の情報（Worker の src/lib/capcutAlignDiagnostics.ts が送る形）の検証
// 例は 2026-12-24 なにわ男子 推しグッズ4選（ジョブ 61ee27c8）の実際の情報
const NANIWA = {
  v: 1,
  threshold: 0.5,
  method: 'mixed',
  scenes: [
    { id: '01-hook', script: 'なにわ男子推し必見！チェックしたい推しグッズ4選！', kana: 'なにわだんしおしひっけん！ちぇっくしたいおしぐっずよんせん！', srt: 'なにわ男子推し必見チェックしたい推しグッズ4選', cueIndices: [1, 2, 3, 4], start: 0.4, end: 4.67, similarity: 1 },
    { id: '03-second', script: 'Blu-ray付きのCD', kana: 'ぶるーれいつきのしーでぃー', srt: 'ブルーレイ', cueIndices: [7], start: 8.8, end: 9.6, similarity: 0.38 },
  ],
  missingCaptions: [{ start: 9.6, end: 10.96, sceneId: '03-second' }],
  audioSeconds: 25.44,
};

describe('対応付けの失敗の確認用の情報', () => {
  it('Worker の形をそのまま読む', () => {
    const d = parseAlignDiagnostics(NANIWA);
    expect(d).not.toBeNull();
    expect(d!.scenes[1]).toEqual(NANIWA.scenes[1]);
    expect(d!.missingCaptions).toEqual([{ start: 9.6, end: 10.96, sceneId: '03-second' }]);
    expect(alignDiagnosticsOfResult({ alignDiagnostics: NANIWA })?.threshold).toBe(0.5);
  });
  it('形が違う・区分の ID が不正・一致度が範囲外なら保存しない（null）', () => {
    expect(parseAlignDiagnostics(null)).toBeNull();
    expect(parseAlignDiagnostics({ ...NANIWA, v: 2 })).toBeNull();
    expect(parseAlignDiagnostics({ ...NANIWA, scenes: [] })).toBeNull();
    expect(parseAlignDiagnostics({ ...NANIWA, scenes: [{ ...NANIWA.scenes[0], id: '../x' }] })).toBeNull();
    expect(parseAlignDiagnostics({ ...NANIWA, threshold: 3 })).toBeNull();
    // 一致度だけ範囲外 → その値は表示しない（null）
    expect(parseAlignDiagnostics({ ...NANIWA, scenes: [{ ...NANIWA.scenes[1], similarity: 7 }] })!.scenes[0].similarity).toBeNull();
    // 区切り方が無い（字幕の原文なし）区分も読む
    expect(parseAlignDiagnostics({ ...NANIWA, scenes: [{ ...NANIWA.scenes[1], srt: null }] })!.scenes[0].srt).toBeNull();
  });
  it('長すぎる文は切り詰め、字幕漏れの時間帯の不正な値は外す', () => {
    const d = parseAlignDiagnostics({ ...NANIWA, scenes: [{ ...NANIWA.scenes[1], srt: 'あ'.repeat(1000) }], missingCaptions: [{ start: 5, end: 3, sceneId: null }, { start: 1, end: 2, sceneId: 'bad id' }] });
    expect(d!.scenes[0].srt).toHaveLength(400);
    expect(d!.missingCaptions).toEqual([{ start: 1, end: 2, sceneId: null }]);
  });
  it('完了したジョブ・情報の無い失敗のジョブは null（従来の表示のまま）', () => {
    expect(alignDiagnosticsOfResult(null)).toBeNull();
    expect(alignDiagnosticsOfResult({ narrationSrt: '1\n…' })).toBeNull();
  });
});
