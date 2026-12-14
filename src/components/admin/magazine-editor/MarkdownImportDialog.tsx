'use client';
// 推しサーチ MAGAZINE：Markdown の取り込み（ChatGPT・Claude などで書いた記事を本文に入れる）。
// 1. Markdown を貼り付ける（または .md / .txt ファイルを選ぶ）→「変換して確認」
// 2. 変換結果のプレビュー・取り込めなかった要素の警告を確認する
// 3. 本文がすでにあるときは「置き換える / 末尾に追加 / 先頭に追加」を選ぶ（置き換えは確認のチェックが必要）
// 変換は src/lib/magazine/markdown-import.ts（HTML にせず構文木から組み立てる・危険な URL や HTML は取り込まない）。
import { useEffect, useRef, useState } from 'react';
import ArticleRenderer from '@/components/magazine/ArticleRenderer';
import { MARKDOWN_MAX_CHARS, markdownToDoc, type MarkdownImportResult } from '@/lib/magazine/markdown-import';
import type { MzDoc } from '@/lib/magazine/content-schema';

export type ImportMode = 'replace' | 'append' | 'prepend';

interface Props {
  /** 本文に何か書かれているか（空なら置き換え・追加の選択は出さない） */
  hasContent: boolean;
  currentTitle: string;
  onApply: (doc: MzDoc, mode: ImportMode, title: string | null) => void;
  onClose: () => void;
}

const SAMPLE = `# 記事タイトル（# は記事タイトルになります）

導入文です。**太字**・*斜体*・[リンク](https://oshi-search.jp/support-ads) が使えます。

## 見出し2

- 箇条書き
- 箇条書き

| 項目 | 内容 |
| --- | --- |
| 例 | 表は1行目が見出しになります |
`;

export default function MarkdownImportDialog({ hasContent, currentTitle, onApply, onClose }: Props) {
  const [text, setText] = useState('');
  const [result, setResult] = useState<MarkdownImportResult | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [mode, setMode] = useState<ImportMode>(hasContent ? 'append' : 'replace');
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [useTitle, setUseTitle] = useState(!currentTitle.trim());
  const dialogRef = useRef<HTMLDivElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  // 変換したら結果の欄を見せる（スマホでは入力欄の下にあるため）
  useEffect(() => {
    if (result) resultRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [result]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    dialogRef.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  function convert() {
    setResult(null);
    const r = markdownToDoc(text);
    if (!r.ok) {
      setErrors(r.errors);
      return;
    }
    setErrors([]);
    setResult(r);
  }

  async function readFile(f: File | undefined) {
    if (!f) return;
    if (f.size > MARKDOWN_MAX_CHARS * 4) {
      setErrors(['ファイルが大きすぎます']);
      return;
    }
    setText(await f.text());
    setResult(null);
  }

  const needsConfirm = hasContent && mode === 'replace';
  const canApply = !!result && (!needsConfirm || confirmReplace);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-2 sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Markdown を取り込む"
        className="w-full max-w-6xl max-h-[94vh] flex flex-col bg-white rounded shadow-xl outline-none"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b">
          <h2 className="font-bold">Markdown を取り込む</h2>
          <button type="button" onClick={onClose} className="text-slate-500 hover:text-slate-900 px-2" aria-label="閉じる">✕</button>
        </div>

        <div className="grid gap-4 p-4 overflow-auto lg:grid-cols-2 min-h-0">
          {/* 入力 */}
          <div className="space-y-2 text-sm min-w-0">
            <p className="text-xs text-slate-600">
              ChatGPT・Claude などで書いた Markdown を貼り付けてください。対応：見出し（# はタイトル、##〜#### は H2〜H4）・段落・太字・斜体・箇条書き・番号付きリスト・表・引用・リンク・区切り線。
              HTML・画像・危険なリンクは取り込まず、警告を表示します。
            </p>
            <textarea
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setResult(null);
              }}
              rows={18}
              maxLength={MARKDOWN_MAX_CHARS}
              placeholder={SAMPLE}
              aria-label="Markdown"
              className="w-full border rounded p-2 font-mono text-[13px] leading-relaxed"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={convert} disabled={!text.trim()} className="px-4 py-2 rounded bg-slate-900 text-white font-bold disabled:opacity-40">
                変換して確認
              </button>
              <label className="text-xs text-slate-600">
                またはファイルを選ぶ（.md / .txt）：
                <input type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" onChange={(e) => void readFile(e.target.files?.[0])} className="ml-1 text-xs" />
              </label>
              <span className="ml-auto text-xs text-slate-400">{text.length.toLocaleString()} / {MARKDOWN_MAX_CHARS.toLocaleString()} 文字</span>
            </div>
            {errors.length > 0 && (
              <ul className="p-2 border border-red-300 bg-red-50 text-red-800 text-xs rounded space-y-0.5">
                {errors.map((e) => (
                  <li key={e}>✕ {e}</li>
                ))}
              </ul>
            )}
          </div>

          {/* 確認 */}
          <div ref={resultRef} className="space-y-3 text-sm min-w-0 scroll-mt-2">
            {!result ? (
              <div className="h-full min-h-[200px] flex items-center justify-center border border-dashed rounded text-xs text-slate-400 p-4 text-center">
                「変換して確認」を押すと、ここに取り込み後の見た目と注意点が表示されます
              </div>
            ) : (
              <>
                <p className="text-xs text-slate-600">
                  見出し {result.stats.headings} ・ 段落 {result.stats.paragraphs} ・ リスト {result.stats.lists} ・ 表 {result.stats.tables} ・ リンク {result.stats.links}
                </p>
                {result.warnings.length > 0 ? (
                  <div className="p-2 border border-amber-300 bg-amber-50 text-amber-900 text-xs rounded">
                    <p className="font-bold mb-1">取り込めなかった・変えて取り込んだ要素（{result.warnings.length}件）</p>
                    <ul className="space-y-0.5 max-h-40 overflow-auto">
                      {result.warnings.map((w, i) => (
                        <li key={i}>△ {w}</li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="text-xs text-green-700">すべての要素を取り込めます</p>
                )}
                {result.title && (
                  <label className="flex items-start gap-2 text-xs">
                    <input type="checkbox" checked={useTitle} onChange={(e) => setUseTitle(e.target.checked)} className="mt-0.5" />
                    <span>
                      先頭の「# {result.title}」を記事タイトルにする
                      {currentTitle.trim() && <span className="text-slate-500">（いまのタイトル「{currentTitle}」を置き換えます）</span>}
                    </span>
                  </label>
                )}
                {hasContent && (
                  <fieldset className="p-2 border rounded text-xs space-y-1">
                    <legend className="px-1 font-bold">本文がすでにあります。取り込み方を選んでください</legend>
                    {(
                      [
                        ['append', '末尾に追加する（いまの本文は残す）'],
                        ['prepend', '先頭に追加する（いまの本文は残す）'],
                        ['replace', 'いまの本文を置き換える'],
                      ] as const
                    ).map(([k, label]) => (
                      <label key={k} className="flex items-center gap-2">
                        <input type="radio" name="mz-import-mode" checked={mode === k} onChange={() => setMode(k)} />
                        {label}
                      </label>
                    ))}
                    {mode === 'replace' && (
                      <label className="flex items-start gap-2 mt-1 p-1.5 bg-red-50 text-red-800 rounded">
                        <input type="checkbox" checked={confirmReplace} onChange={(e) => setConfirmReplace(e.target.checked)} className="mt-0.5" />
                        <span>いまの本文が消えることを確認しました（保存するまでは「元に戻す」で戻せます。保存前の版は保存履歴にも残ります）</span>
                      </label>
                    )}
                  </fieldset>
                )}
                <div className="border rounded max-h-[46vh] overflow-auto px-4 py-4 bg-white">
                  <ArticleRenderer doc={result.doc} preview />
                </div>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 px-4 py-3 border-t bg-slate-50">
          <span className="mr-auto text-xs text-slate-500">取り込んだ後は通常のエディターで編集できます。保存するまで記事には反映されません。</span>
          <button type="button" onClick={onClose} className="px-3 py-2 rounded border bg-white">キャンセル</button>
          <button
            type="button"
            disabled={!canApply}
            onClick={() => result && onApply(result.doc, hasContent ? mode : 'replace', useTitle ? result.title : null)}
            className="px-4 py-2 rounded bg-orange-600 text-white font-bold disabled:opacity-40"
          >
            エディターに取り込む
          </button>
        </div>
      </div>
    </div>
  );
}
