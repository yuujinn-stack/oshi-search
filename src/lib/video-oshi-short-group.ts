/**
 * 推し紹介 ショートV1（oshi-short-v1）のグループ版のジョブ。テンプレート固有入力 { version: 1, oshiShortTarget: 'group' } で、
 * person_name にグループ名を入れる（人物のジョブは従来どおりテンプレート固有入力なし）。
 * 推し活で損してるかも？の入力（target）と取り違えないよう専用の項目名にしている。正本の判定は oshi-video-maker の
 * scripts/worker/videoWorker.ts（isOshiShortGroupJob）。対応する Worker はテンプレートの報告に groupTarget: true を付ける。
 */
export const OSHI_SHORT_GROUP_INPUT = { version: 1, oshiShortTarget: 'group' } as const;

export type OshiShortGroupInput = typeof OSHI_SHORT_GROUP_INPUT;

/** グループ版の入力か（出力先SNSの指定 snsOutput は呼び出し側で分けてから渡す。他の項目があれば別の入力として扱う） */
export function isOshiShortGroupInput(raw: unknown): raw is OshiShortGroupInput {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const obj = raw as Record<string, unknown>;
  const keys = Object.keys(obj).filter((k) => k !== 'snsOutput');
  return keys.length === 2 && obj.version === 1 && obj.oshiShortTarget === 'group';
}
