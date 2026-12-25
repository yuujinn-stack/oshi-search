'use client';

import type { AlignDiagnostics } from '@/lib/video-capcut-align-diagnostics';

const sec = (n: number | null) => (n === null ? '—' : `${n.toFixed(2)}秒`);

/**
 * CapCut 音声の字幕と台本の対応付けに失敗したジョブ: 区分ごとの台本・SRT字幕の原文・時刻・一致度と、字幕漏れが疑われる時間帯。
 * 一致度が基準未満の区分は赤。表示するだけ（基準・判定は変えない）
 */
export default function AlignDiagnosticsPanel({ diagnostics }: { diagnostics: AlignDiagnostics }) {
  const d = diagnostics;
  return (
    <div className="space-y-2 text-xs text-slate-800">
      <p className="font-bold text-red-700">
        字幕(SRT)と台本の対応付けの詳細（一致度の基準 {d.threshold.toFixed(2)}・{d.method === 'mixed' ? '表記の混在を考慮した照合' : '字幕のまとまり単位の照合'}の結果
        {d.audioSeconds !== null ? `・音声 ${d.audioSeconds.toFixed(2)}秒` : ''}）
      </p>
      <div className="overflow-x-auto">
        <table className="min-w-full border border-red-100 bg-white">
          <thead>
            <tr className="bg-red-50 text-red-800">
              <th className="text-left px-2 py-1 font-bold">区分</th>
              <th className="text-left px-2 py-1 font-bold">台本（表示用／読み）</th>
              <th className="text-left px-2 py-1 font-bold">対応付けた SRT 字幕の原文</th>
              <th className="text-left px-2 py-1 font-bold whitespace-nowrap">字幕の時刻</th>
              <th className="text-left px-2 py-1 font-bold">一致度</th>
            </tr>
          </thead>
          <tbody>
            {d.scenes.map((s) => {
              const low = s.similarity !== null && s.similarity < d.threshold;
              const gaps = d.missingCaptions.filter((g) => g.sceneId === s.id);
              return (
                <tr key={s.id} className={`border-t border-red-100 align-top ${low ? 'bg-red-50' : ''}`}>
                  <td className="px-2 py-1 font-mono whitespace-nowrap">{s.id}</td>
                  <td className="px-2 py-1">
                    <div>{s.script}</div>
                    <div className="text-gray-500">{s.kana}</div>
                  </td>
                  <td className="px-2 py-1">
                    {s.srt === null ? <span className="text-gray-500">（区切り方を決められませんでした）</span> : <span>「{s.srt}」</span>}
                    {s.cueIndices.length > 0 && <div className="text-gray-500">字幕の番号 {s.cueIndices.join(', ')}</div>}
                    {gaps.map((g) => (
                      <div key={`${g.start}-${g.end}`} className="text-red-700 font-bold">
                        字幕漏れの疑い: {g.start.toFixed(2)}〜{g.end.toFixed(2)}秒（音声はあるが字幕が無い）
                      </div>
                    ))}
                  </td>
                  <td className="px-2 py-1 whitespace-nowrap">
                    {sec(s.start)}〜{sec(s.end)}
                  </td>
                  <td className={`px-2 py-1 whitespace-nowrap ${low ? 'text-red-700 font-bold' : ''}`}>{s.similarity === null ? '—' : s.similarity.toFixed(2)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {d.missingCaptions.length > 0 ? (
        <p className="text-red-700">
          字幕が無いのに音声がある時間帯（字幕漏れの疑い）: {d.missingCaptions.map((g) => `${g.start.toFixed(2)}〜${g.end.toFixed(2)}秒${g.sceneId ? `（${g.sceneId}）` : ''}`).join('・')}。
          CapCut の自動字幕がその部分を書き起こしていない可能性があります。CapCut で字幕を台本どおりに直して書き出し直してください。
        </p>
      ) : (
        <p className="text-gray-600">字幕が無いのに音声がある時間帯は見つかりませんでした（字幕の誤認識・台本と違う読み上げの可能性があります）。</p>
      )}
    </div>
  );
}
