import { describe, expect, it } from 'vitest';
import { isOshiShortGroupInput, OSHI_SHORT_GROUP_INPUT } from '../video-oshi-short-group';

describe('isOshiShortGroupInput（推し紹介 ショートV1のグループ版）', () => {
  it('グループ版の入力（出力先SNSの指定つきも）', () => {
    expect(isOshiShortGroupInput(OSHI_SHORT_GROUP_INPUT)).toBe(true);
    expect(isOshiShortGroupInput({ ...OSHI_SHORT_GROUP_INPUT, snsOutput: { targets: ['instagram'] } })).toBe(true);
  });
  it('推し活で損してるかも？の入力（target）や他の入力・人物のジョブ（入力なし）は対象外', () => {
    expect(isOshiShortGroupInput({ version: 1, target: 'group' })).toBe(false);
    expect(isOshiShortGroupInput({ version: 1, oshiShortTarget: 'group', audio: {} })).toBe(false);
    expect(isOshiShortGroupInput({ version: 2, oshiShortTarget: 'group' })).toBe(false);
    expect(isOshiShortGroupInput(null)).toBe(false);
    expect(isOshiShortGroupInput(undefined)).toBe(false);
  });
});
