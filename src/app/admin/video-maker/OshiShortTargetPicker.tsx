'use client';

import CopyButton from './CopyButton';
import type { SonkamoGroupOption } from './SonkamoTargetPicker';

// 推し紹介 ショートV1（Worker がテンプレートの報告に groupTarget: true を付けたときだけ）: 人物単位／グループ単位の切り替え。
// 人物単位は従来の人物選択（この部品は切り替えだけを出す）。グループ単位はグループを1つ選んで1本。
// CapCut 音声は人物と同じ運用（台本の読みをCapCutで読み上げ → 受信フォルダに「{ファイル名}.wav / .srt」）。
// グループの台本は、そのグループの自動音声のジョブを一度作るとWorkerが素材を取得して報告する。

export interface OshiShortPick {
  target: 'person' | 'group';
  group: string;
}

export const EMPTY_OSHI_SHORT_PICK: OshiShortPick = { target: 'person', group: '' };

export interface OshiShortGroupCapcut {
  status: 'ready' | 'stale' | 'missing' | 'check_failed';
  message: string;
  scriptText: string | null;
  speechScriptText?: string | null;
  fileBaseName: string;
}

const STATUS_LABEL: Record<OshiShortGroupCapcut['status'], string> = {
  ready: '🟢 使用可能',
  stale: '🟡 台本が変わったため録り直しが必要',
  missing: '⚪ 未保存',
  check_failed: '🔴 確認エラー',
};

export default function OshiShortTargetPicker({
  groups,
  value,
  onChange,
  capcutMode,
  groupCapcut,
}: {
  groups: SonkamoGroupOption[];
  value: OshiShortPick;
  onChange: (next: OshiShortPick) => void;
  capcutMode: boolean;
  groupCapcut: OshiShortGroupCapcut | null;
}) {
  return (
    <div className="space-y-2 mb-3">
      <div className="flex gap-4 text-sm">
        {(['person', 'group'] as const).map((t) => (
          <label key={t} className="flex items-center gap-1.5 cursor-pointer">
            <input type="radio" name="oshi-short-target" checked={value.target === t} onChange={() => onChange({ ...value, target: t })} />
            {t === 'person' ? '人物単位（1人1本）' : 'グループ単位（グループ1つで1本）'}
          </label>
        ))}
      </div>
      {value.target === 'group' && (
        <div className="space-y-2">
          <select
            value={value.group}
            onChange={(e) => onChange({ ...value, group: e.target.value })}
            className="w-full sm:w-80 border border-gray-300 rounded px-2 py-1.5 text-sm"
          >
            <option value="">グループを選ぶ</option>
            {groups.map((g) => (
              <option key={g.name} value={g.name}>
                {g.name}（メンバー{g.members.length}人）
              </option>
            ))}
          </select>
          <p className="text-xs text-gray-500">
            グループページの実画面・メンバーの出演作品（重複なし）・メンバー名と出演作品名・配信サービス・関連商品で1本作ります。
          </p>
          {capcutMode && value.group && (
            groupCapcut ? (
              <div className="text-xs border border-gray-200 rounded p-2 space-y-1.5">
                <p>
                  CapCut保存済み音声: <span className="font-bold">{STATUS_LABEL[groupCapcut.status]}</span>
                  {groupCapcut.status !== 'ready' && <span className="text-gray-500">（{groupCapcut.message}）</span>}
                </p>
                <p className="text-gray-600">
                  受信フォルダのファイル名: <code>{groupCapcut.fileBaseName}.wav</code> / <code>.srt</code>
                </p>
                {groupCapcut.speechScriptText && (
                  <div className="flex items-start gap-2">
                    <pre className="whitespace-pre-wrap bg-gray-50 rounded p-2 flex-1">{groupCapcut.speechScriptText}</pre>
                    <CopyButton text={groupCapcut.speechScriptText} label="読み台本をコピー" />
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-amber-700 bg-amber-50 rounded p-2">
                このグループの台本はまだありません。先に「自動音声」でこのグループの動画を1本作ると、Workerがグループページを取得してCapCut用の台本を用意します。
              </p>
            )
          )}
        </div>
      )}
    </div>
  );
}
