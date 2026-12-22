'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  X_DEFAULT_URL,
  X_MAX_WEIGHTED,
  X_TEMPLATES,
  X_TEMPLATE_IDS,
  X_TEMPLATE_MODES,
  X_TIMINGS,
  buildXPost,
  cleanName,
  cleanProgram,
  countChars,
  countXWeighted,
  isValidUrl,
  parseHashtags,
  parseMultiProgramLines,
  parseSameProgramNames,
  planPosts,
  xTemplateLabel,
  type XBulkTarget,
  type XParseIssue,
  type XTemplateId,
  type XTemplateMode,
  type XTiming,
} from '@/lib/x-post/templates';

export interface NameSuggestion {
  name: string;
  kind: 'person' | 'group';
  /** 人物の所属グループなど（表示用） */
  sub?: string;
}

type InputMode = 'single' | 'same' | 'multi';

interface ResultItem {
  id: string;
  name: string;
  program: string;
  timing: XTiming;
  url: string;
  hashtags: string[];
  templateId: XTemplateId;
  /** テンプレートから作った文（編集の有無の判定用） */
  generated: string;
  text: string;
}

interface Settings {
  program: string;
  timing: XTiming;
  hashtags: string;
  url: string;
  templateMode: XTemplateMode;
  templateId: XTemplateId;
  inputMode: InputMode;
  recentPrograms: string[];
}

const STORAGE_KEY = 'admin-x-post-settings-v1';
const RECENT_PROGRAMS_MAX = 10;
const BULK_SEPARATOR = '\n\n――――――――――\n\n';

const DEFAULT_SETTINGS: Settings = {
  program: '',
  timing: 'none',
  hashtags: '',
  url: X_DEFAULT_URL,
  templateMode: 'single',
  templateId: 'A',
  inputMode: 'single',
  recentPrograms: [],
};

function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const v = JSON.parse(raw) as Partial<Settings>;
    return {
      program: typeof v.program === 'string' ? v.program : '',
      timing: X_TIMINGS.some((t) => t.id === v.timing) ? (v.timing as XTiming) : 'none',
      hashtags: typeof v.hashtags === 'string' ? v.hashtags : '',
      url: typeof v.url === 'string' && v.url.trim() ? v.url : X_DEFAULT_URL,
      templateMode: X_TEMPLATE_MODES.some((m) => m.id === v.templateMode) ? (v.templateMode as XTemplateMode) : 'single',
      templateId: X_TEMPLATE_IDS.includes(v.templateId as XTemplateId) ? (v.templateId as XTemplateId) : 'A',
      inputMode: v.inputMode === 'same' || v.inputMode === 'multi' ? v.inputMode : 'single',
      recentPrograms: Array.isArray(v.recentPrograms) ? v.recentPrograms.filter((p): p is string => typeof p === 'string').slice(0, RECENT_PROGRAMS_MAX) : [],
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function saveSettings(s: Settings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    /* 保存できなくても作成は続ける */
  }
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

let idSeq = 0;
const newId = () => `x${Date.now().toString(36)}${(idSeq++).toString(36)}`;

// ─── 人物・グループ名の入力（候補から選択 / 自由入力） ─────────────────────────────

function NameInput({
  value,
  onChange,
  suggestions,
  onEnter,
}: {
  value: string;
  onChange: (v: string) => void;
  suggestions: NameSuggestion[];
  onEnter?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);

  const matches = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!q) return [];
    const scored: { s: NameSuggestion; score: number }[] = [];
    for (const s of suggestions) {
      const n = s.name.toLowerCase();
      const score = n === q ? 100 : n.startsWith(q) ? 90 : n.includes(q) ? 80 : (s.sub ?? '').toLowerCase().includes(q) ? 50 : 0;
      if (score > 0) scored.push({ s, score });
    }
    scored.sort((a, b) => b.score - a.score || a.s.name.length - b.s.name.length);
    return scored.slice(0, 20).map((x) => x.s);
  }, [value, suggestions]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const pick = (name: string) => {
    onChange(name);
    setOpen(false);
  };

  return (
    <div ref={boxRef} className="relative">
      <input
        type="text"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          const showing = open && matches.length > 0;
          if (e.key === 'ArrowDown' && showing) {
            e.preventDefault();
            setActive((a) => Math.min(a + 1, matches.length - 1));
          } else if (e.key === 'ArrowUp' && showing) {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === 'Enter') {
            e.preventDefault();
            if (showing && matches[active] && matches[active].name !== value) pick(matches[active].name);
            else {
              setOpen(false);
              onEnter?.();
            }
          } else if (e.key === 'Escape') {
            setOpen(false);
          }
        }}
        placeholder="例：目黒蓮 / ＝LOVE（候補から選択・自由入力どちらも可）"
        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-300"
      />
      {open && matches.length > 0 && (
        <ul className="absolute z-20 mt-1 w-full max-h-72 overflow-auto bg-white border border-gray-200 rounded-lg shadow-lg text-sm">
          {matches.map((s, i) => (
            <li key={`${s.kind}:${s.name}`}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(s.name)}
                onMouseEnter={() => setActive(i)}
                className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${i === active ? 'bg-violet-50' : ''}`}
              >
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-full font-semibold ${
                    s.kind === 'group' ? 'bg-sky-100 text-sky-700' : 'bg-violet-100 text-violet-700'
                  }`}
                >
                  {s.kind === 'group' ? 'グループ' : '人物'}
                </span>
                <span className="text-slate-800">{s.name}</span>
                {s.sub && <span className="text-xs text-gray-400">{s.sub}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ─── 本体 ─────────────────────────────────────────────────────────────────────

export default function XPostClient({ suggestions }: { suggestions: NameSuggestion[] }) {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  const [name, setName] = useState('');
  const [sameNames, setSameNames] = useState('');
  const [multiLines, setMultiLines] = useState('');
  const [results, setResults] = useState<ResultItem[]>([]);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [issues, setIssues] = useState<XParseIssue[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const rotateCursor = useRef(0);

  useEffect(() => {
    setSettings(loadSettings());
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) saveSettings(settings);
  }, [settings, loaded]);

  const update = <K extends keyof Settings>(key: K, value: Settings[K]) => setSettings((s) => ({ ...s, [key]: value }));

  const nameSet = useMemo(() => new Set(suggestions.map((s) => s.name)), [suggestions]);

  const hashtagList = useMemo(() => parseHashtags(settings.hashtags), [settings.hashtags]);

  const rememberProgram = (programs: string[]) => {
    setSettings((s) => {
      const next = [...programs.filter(Boolean), ...s.recentPrograms];
      const uniq = next.filter((p, i) => next.indexOf(p) === i).slice(0, RECENT_PROGRAMS_MAX);
      return { ...s, recentPrograms: uniq };
    });
  };

  const generate = () => {
    setMessage(null);
    setIssues([]);
    const defaultUrl = settings.url.trim() || X_DEFAULT_URL;
    if (!isValidUrl(defaultUrl)) {
      setMessage({ kind: 'error', text: '誘導先URLが正しくありません（https:// で始めてください）' });
      return;
    }

    let targets: XBulkTarget[] = [];
    let parseIssues: XParseIssue[] = [];
    if (settings.inputMode === 'single') {
      const n = cleanName(name);
      const p = cleanProgram(settings.program);
      if (!n || !p) {
        setMessage({ kind: 'error', text: !n ? '人物名・グループ名を入力してください' : '番組名を入力してください' });
        return;
      }
      targets = [{ name: n, program: p }];
    } else if (settings.inputMode === 'same') {
      const p = cleanProgram(settings.program);
      if (!p) {
        setMessage({ kind: 'error', text: '番組名を入力してください' });
        return;
      }
      const r = parseSameProgramNames(sameNames, p);
      targets = r.targets;
      parseIssues = r.issues;
    } else {
      const r = parseMultiProgramLines(multiLines);
      targets = r.targets;
      parseIssues = r.issues;
    }
    setIssues(parseIssues);
    if (targets.length === 0) {
      setMessage({ kind: 'error', text: '作成できる行がありません。入力を確認してください。' });
      return;
    }

    const planned = planPosts(targets, settings.templateMode, settings.templateId, defaultUrl, rotateCursor.current);
    if (settings.templateMode === 'rotate') rotateCursor.current = (rotateCursor.current + targets.length) % X_TEMPLATE_IDS.length;

    const existing = new Set(results.map((r) => r.generated));
    const fresh: ResultItem[] = [];
    let dup = 0;
    for (const p of planned) {
      const text = buildXPost({ ...p, timing: settings.timing, hashtags: hashtagList });
      if (existing.has(text)) {
        dup++;
        continue;
      }
      existing.add(text);
      fresh.push({ id: newId(), ...p, timing: settings.timing, hashtags: hashtagList, generated: text, text });
    }
    setResults((prev) => [...fresh, ...prev]);
    rememberProgram(targets.map((t) => t.program));
    if (settings.inputMode === 'single') setName('');

    const parts = [`${fresh.length}件を作成しました`];
    if (dup > 0) parts.push(`同じ投稿文がすでにあるため${dup}件をスキップ`);
    if (parseIssues.length > 0) parts.push(`${parseIssues.length}行を除外（下記参照）`);
    setMessage({ kind: fresh.length > 0 ? 'ok' : 'error', text: parts.join('・') });
  };

  const regenerate = (id: string, templateId?: XTemplateId) => {
    setResults((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const tid = templateId ?? r.templateId;
        const text = buildXPost({ name: r.name, program: r.program, templateId: tid, timing: r.timing, url: r.url, hashtags: r.hashtags });
        return { ...r, templateId: tid, generated: text, text };
      }),
    );
  };

  const onCopy = async (id: string, text: string) => {
    if (await copyText(text)) {
      setCopiedId(id);
      setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1500);
    } else {
      setMessage({ kind: 'error', text: 'コピーできませんでした。文章を選択して手動でコピーしてください。' });
    }
  };

  const onCopyAll = async () => {
    const texts = results.map((r) => r.text.trim()).filter(Boolean);
    if (texts.length === 0) return;
    await onCopy('__all__', texts.join(BULK_SEPARATOR));
  };

  const overCount = results.filter((r) => countXWeighted(r.text) > X_MAX_WEIGHTED).length;

  const inputModeTabs: { id: InputMode; label: string }[] = [
    { id: 'single', label: '単体作成' },
    { id: 'same', label: '同一番組の一括作成' },
    { id: 'multi', label: '異なる番組の一括作成' },
  ];

  const singleNameKnown = name.trim() && nameSet.has(name.trim());

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-6 items-start">
      {/* ── 入力 ── */}
      <section className="bg-white border border-gray-200 rounded-xl p-5 space-y-5 lg:sticky lg:top-4">
        <div className="flex gap-1 bg-gray-100 rounded-lg p-1 text-xs">
          {inputModeTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => update('inputMode', t.id)}
              className={`flex-1 px-2 py-1.5 rounded-md font-semibold ${
                settings.inputMode === t.id ? 'bg-white text-violet-700 shadow-sm' : 'text-gray-500 hover:text-slate-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {settings.inputMode !== 'multi' && (
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              番組名 <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={settings.program}
              onChange={(e) => update('program', e.target.value)}
              placeholder="例：CDTVライブ！ライブ！"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-300"
            />
            {settings.recentPrograms.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-2">
                {settings.recentPrograms.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => update('program', p)}
                    className="text-[11px] px-2 py-0.5 rounded-full border border-gray-200 text-gray-600 hover:border-violet-300 hover:text-violet-700"
                  >
                    {p}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {settings.inputMode === 'single' && (
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              人物名・グループ名 <span className="text-red-500">*</span>
            </label>
            <NameInput value={name} onChange={setName} suggestions={suggestions} onEnter={generate} />
            {name.trim() && !singleNameKnown && (
              <p className="text-[11px] text-gray-400 mt-1">登録外の名前です（入力どおりに使います）</p>
            )}
          </div>
        )}

        {settings.inputMode === 'same' && (
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              人物名・グループ名（1行に1名） <span className="text-red-500">*</span>
            </label>
            <textarea
              value={sameNames}
              onChange={(e) => setSameNames(e.target.value)}
              rows={6}
              placeholder={'目黒蓮\n山田涼介\n＝LOVE'}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-violet-300"
            />
            <p className="text-[11px] text-gray-400 mt-1">空行・同じ名前の重複は自動で除外します。</p>
          </div>
        )}

        {settings.inputMode === 'multi' && (
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              人物名｜番組名（｜URL） <span className="text-red-500">*</span>
            </label>
            <textarea
              value={multiLines}
              onChange={(e) => setMultiLines(e.target.value)}
              rows={7}
              placeholder={'目黒蓮｜CDTVライブ！ライブ！\n山田涼介｜ミュージックステーション\n＝LOVE｜有吉ゼミ｜https://oshi-search.jp/'}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-violet-300"
            />
            <p className="text-[11px] text-gray-400 mt-1">
              区切りは全角「｜」・半角「|」・タブ。3列目に URL を書くとその行だけ誘導先を変えられます（省略時は下の誘導先URL）。
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">投稿タイミング</label>
            <div className="flex flex-wrap gap-1">
              {X_TIMINGS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => update('timing', t.id)}
                  className={`text-xs px-2.5 py-1 rounded-full border ${
                    settings.timing === t.id ? 'bg-violet-600 border-violet-600 text-white' : 'border-gray-300 text-gray-600 hover:border-violet-300'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">ハッシュタグ</label>
            <input
              type="text"
              value={settings.hashtags}
              onChange={(e) => update('hashtags', e.target.value)}
              placeholder="例：#CDTV #目黒蓮"
              className="w-full border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-300"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">誘導先URL</label>
          <div className="flex gap-2">
            <input
              type="url"
              value={settings.url}
              onChange={(e) => update('url', e.target.value)}
              className={`flex-1 border rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-300 ${
                settings.url.trim() && !isValidUrl(settings.url) ? 'border-red-400' : 'border-gray-300'
              }`}
            />
            {settings.url !== X_DEFAULT_URL && (
              <button type="button" onClick={() => update('url', X_DEFAULT_URL)} className="text-xs text-gray-500 hover:text-violet-600 whitespace-nowrap">
                初期値に戻す
              </button>
            )}
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">テンプレート</label>
          <div className="space-y-1">
            {X_TEMPLATE_MODES.map((m) => (
              <label key={m.id} className="flex items-center gap-2 text-sm text-slate-700">
                <input type="radio" name="x-template-mode" checked={settings.templateMode === m.id} onChange={() => update('templateMode', m.id)} />
                {m.label}
              </label>
            ))}
          </div>
          {settings.templateMode === 'single' && (
            <select
              value={settings.templateId}
              onChange={(e) => update('templateId', e.target.value as XTemplateId)}
              className="mt-2 w-full border border-gray-300 rounded-lg px-3 py-1.5 text-sm"
            >
              {X_TEMPLATES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          )}
        </div>

        <button
          type="button"
          onClick={generate}
          className="w-full bg-violet-600 hover:bg-violet-700 text-white font-bold rounded-lg py-2.5 text-sm"
        >
          投稿文を作成
        </button>

        {message && (
          <p className={`text-xs rounded-lg px-3 py-2 ${message.kind === 'ok' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'}`}>
            {message.text}
          </p>
        )}
        {issues.length > 0 && (
          <ul className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 space-y-0.5">
            {issues.map((i) => (
              <li key={i.line}>
                {i.line}行目「{i.text}」：{i.reason}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ── 結果 ── */}
      <section className="space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-sm font-bold text-slate-700">
            生成結果 <span className="text-gray-400 font-normal">{results.length}件</span>
            {overCount > 0 && <span className="ml-2 text-xs text-red-600">280超過 {overCount}件</span>}
          </h2>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={results.length === 0}
              onClick={onCopyAll}
              className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-800 text-white disabled:opacity-40"
            >
              {copiedId === '__all__' ? 'コピーしました' : 'すべてコピー'}
            </button>
            <button
              type="button"
              disabled={results.length === 0}
              onClick={() => {
                if (window.confirm(`生成結果 ${results.length}件 をすべて削除しますか？`)) setResults([]);
              }}
              className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-gray-300 text-gray-600 disabled:opacity-40"
            >
              すべて削除
            </button>
          </div>
        </div>

        {results.length === 0 && (
          <p className="text-xs text-gray-400 bg-white border border-dashed border-gray-300 rounded-xl p-8 text-center">
            人物名・グループ名と番組名を入力して「投稿文を作成」を押すと、ここに投稿文が並びます。
          </p>
        )}

        {results.map((r) => {
          const weighted = countXWeighted(r.text);
          const over = weighted > X_MAX_WEIGHTED;
          const edited = r.text !== r.generated;
          return (
            <article key={r.id} className={`bg-white border rounded-xl p-4 ${over ? 'border-red-300' : 'border-gray-200'}`}>
              <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
                <div className="text-xs text-slate-700 flex items-center gap-2 flex-wrap">
                  <span className="font-bold">{r.name}</span>
                  <span className="text-gray-400">／</span>
                  <span>{r.program}</span>
                  {r.timing !== 'none' && (
                    <span className="px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-600">{X_TIMINGS.find((t) => t.id === r.timing)?.label}</span>
                  )}
                  {edited && <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700">編集済み</span>}
                </div>
                <select
                  value={r.templateId}
                  onChange={(e) => {
                    if (edited && !window.confirm('編集した内容は失われます。テンプレートを変更しますか？')) return;
                    regenerate(r.id, e.target.value as XTemplateId);
                  }}
                  className="text-xs border border-gray-300 rounded-md px-2 py-1"
                  title="テンプレートを変更して再生成"
                >
                  {X_TEMPLATES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {xTemplateLabel(t.id)}
                    </option>
                  ))}
                </select>
              </div>

              <textarea
                value={r.text}
                onChange={(e) => setResults((prev) => prev.map((x) => (x.id === r.id ? { ...x, text: e.target.value } : x)))}
                rows={Math.min(14, Math.max(5, r.text.split('\n').length + 1))}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-violet-300 whitespace-pre-wrap"
              />

              <div className="flex items-center justify-between gap-2 flex-wrap mt-2">
                <p className={`text-xs ${over ? 'text-red-600 font-semibold' : 'text-gray-500'}`}>
                  {countChars(r.text)}文字 ／ X換算 {weighted}/{X_MAX_WEIGHTED}
                  {over && '（上限超過）'}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (edited && !window.confirm('編集した内容は失われます。テンプレートから作り直しますか？')) return;
                      regenerate(r.id);
                    }}
                    className="text-xs px-2.5 py-1 rounded-md border border-gray-300 text-gray-600 hover:border-violet-300"
                  >
                    再生成
                  </button>
                  <button
                    type="button"
                    onClick={() => setResults((prev) => prev.filter((x) => x.id !== r.id))}
                    className="text-xs px-2.5 py-1 rounded-md border border-gray-300 text-gray-600 hover:border-red-300 hover:text-red-600"
                  >
                    削除
                  </button>
                  <button
                    type="button"
                    onClick={() => onCopy(r.id, r.text)}
                    className="text-xs font-semibold px-3 py-1 rounded-md bg-violet-600 text-white hover:bg-violet-700"
                  >
                    {copiedId === r.id ? 'コピーしました' : 'コピー'}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
}
