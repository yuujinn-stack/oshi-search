'use client';
// 推しサーチ MAGAZINE エディターのツールバー（文字の装飾・ブロックの追加・表の操作）。
import { useEditorState, type Editor } from '@tiptap/react';
import { insertBlock } from './insert-block';
import { BALLOON_PRESETS, BOX_VARIANTS, MARKER_COLORS, TEXT_COLORS, isAllowedLinkHref } from '@/lib/magazine/content-schema';
import { AFFILIATE_FORMATS, EXTERNAL_AD_STATUS_LABEL, MAGAZINE_AFFILIATES, isAffiliateUrl, type ExternalAdInfo } from '@/lib/magazine/affiliates';

interface Props {
  editor: Editor;
  /** アフィリエイト管理（DB：推し活サービス・VOD配信）の広告（未承認・停止中も選べる。状態を添えて表示） */
  adCatalog?: readonly ExternalAdInfo[];
  onInsertImage: () => void;
  onImportMarkdown: () => void;
}

function Btn({ active, disabled, onClick, label, children }: { active?: boolean; disabled?: boolean; onClick: () => void; label: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`h-8 min-w-8 px-2 text-sm rounded border transition-colors disabled:opacity-40 ${
        active ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-100'
      }`}
    >
      {children}
    </button>
  );
}

const Sep = () => <span className="w-px h-6 bg-slate-300 mx-1" aria-hidden="true" />;

export default function Toolbar({ editor, adCatalog = [], onInsertImage, onImportMarkdown }: Props) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      block: e.isActive('heading', { level: 2 }) ? 'h2' : e.isActive('heading', { level: 3 }) ? 'h3' : e.isActive('heading', { level: 4 }) ? 'h4' : 'p',
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      underline: e.isActive('underline'),
      strike: e.isActive('strike'),
      link: e.isActive('link'),
      bullet: e.isActive('bulletList'),
      ordered: e.isActive('orderedList'),
      quote: e.isActive('blockquote'),
      inTable: e.isActive('table'),
      color: (e.getAttributes('textStyle').color as string | undefined) ?? '',
      marker: e.isActive('highlight') ? ((e.getAttributes('highlight').color as string | undefined) ?? MARKER_COLORS[0].value) : '',
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });

  const chain = () => editor.chain().focus();

  function setBlock(v: string) {
    if (v === 'p') chain().setParagraph().run();
    else chain().setHeading({ level: Number(v.slice(1)) as 2 | 3 | 4 }).run();
  }

  function editLink() {
    const prev = (editor.getAttributes('link').href as string | undefined) ?? '';
    const input = window.prompt('リンク先のURL（https://〜、サイト内は /person/〜 など。空にするとリンクを外します）', prev);
    if (input === null) return;
    const href = input.trim();
    if (!href) {
      chain().extendMarkRange('link').unsetLink().run();
      return;
    }
    if (!isAllowedLinkHref(href)) {
      window.alert('このURLは使えません（https:// ・ http:// ・ / で始まるサイト内のパス ・ #見出し だけ）');
      return;
    }
    if (isAffiliateUrl(href)) {
      window.alert('広告（ASP）のリンクは本文に直接貼れません。「＋ブロックを追加」の「広告（PR）」から広告ブロックを入れてください');
      return;
    }
    if (editor.state.selection.empty && !s.link) {
      chain().insertContent({ type: 'text', text: href, marks: [{ type: 'link', attrs: { href } }] }).run();
    } else {
      chain().extendMarkRange('link').setLink({ href }).run();
    }
  }

  function insert(kind: string) {
    if (kind === 'image') return onInsertImage();
    if (kind === 'table') {
      if (editor.isActive('table')) return; // 表の中に表は作れない
      if (editor.state.selection.$from.depth > 1) {
        insertBlock(editor, { type: 'paragraph' });
      }
      return void chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
    }
    if (kind === 'hr') return void insertBlock(editor, { type: 'horizontalRule' });
    if (kind === 'button') {
      return void insertBlock(editor, { type: 'mzButton', attrs: { label: '', href: '', variant: 'orange', newTab: false, sponsored: false } });
    }
    if (kind.startsWith('box:')) {
      return void insertBlock(editor, { type: 'mzBox', attrs: { variant: kind.slice(4) }, content: [{ type: 'paragraph' }] });
    }
    if (kind.startsWith('aff:')) {
      const [, service, format] = kind.split(':');
      return void insertBlock(editor, { type: 'mzAffiliate', attrs: { service, format, label: null } });
    }
    if (kind.startsWith('balloon:')) {
      const [, preset, position] = kind.split(':');
      return void insertBlock(editor, { type: 'mzBalloon', attrs: { preset, position }, content: [{ type: 'paragraph' }] });
    }
  }

  return (
    <div className="sticky top-0 z-20 flex flex-wrap items-center gap-1 p-2 bg-slate-50 border-b border-slate-300" role="toolbar" aria-label="本文の編集">
      <Btn label="元に戻す" disabled={!s.canUndo} onClick={() => chain().undo().run()}>↶</Btn>
      <Btn label="やり直し" disabled={!s.canRedo} onClick={() => chain().redo().run()}>↷</Btn>
      <Sep />
      <select
        aria-label="段落・見出し"
        value={s.block}
        onChange={(e) => setBlock(e.target.value)}
        className="h-8 text-sm border border-slate-300 rounded px-1 bg-white"
      >
        <option value="p">本文</option>
        <option value="h2">見出し2（H2）</option>
        <option value="h3">見出し3（H3）</option>
        <option value="h4">見出し4（H4）</option>
      </select>
      <Sep />
      <Btn label="太字" active={s.bold} onClick={() => chain().toggleBold().run()}><b>B</b></Btn>
      <Btn label="斜体" active={s.italic} onClick={() => chain().toggleItalic().run()}><i>I</i></Btn>
      <Btn label="下線" active={s.underline} onClick={() => chain().toggleUnderline().run()}><u>U</u></Btn>
      <Btn label="取り消し線" active={s.strike} onClick={() => chain().toggleStrike().run()}><s>S</s></Btn>
      <select
        aria-label="文字色"
        value={s.color}
        onChange={(e) => (e.target.value ? chain().setColor(e.target.value).run() : chain().unsetColor().run())}
        className="h-8 text-sm border border-slate-300 rounded px-1 bg-white"
        style={s.color ? { color: s.color, fontWeight: 700 } : undefined}
      >
        <option value="">文字色</option>
        {TEXT_COLORS.map((c) => (
          <option key={c.key} value={c.value} style={{ color: c.value }}>{c.label}</option>
        ))}
      </select>
      <select
        aria-label="マーカー"
        value={s.marker}
        onChange={(e) => (e.target.value ? chain().setHighlight({ color: e.target.value }).run() : chain().unsetHighlight().run())}
        className="h-8 text-sm border border-slate-300 rounded px-1 bg-white"
        style={s.marker ? { background: s.marker } : undefined}
      >
        <option value="">マーカー</option>
        {MARKER_COLORS.map((c) => (
          <option key={c.key} value={c.value}>{c.label}</option>
        ))}
      </select>
      <Btn label="リンク" active={s.link} onClick={editLink}>🔗</Btn>
      <Sep />
      <Btn label="箇条書き" active={s.bullet} onClick={() => chain().toggleBulletList().run()}>•≡</Btn>
      <Btn label="番号付きリスト" active={s.ordered} onClick={() => chain().toggleOrderedList().run()}>1≡</Btn>
      <Btn label="引用" active={s.quote} onClick={() => chain().toggleBlockquote().run()}>❝</Btn>
      <Sep />
      <select
        aria-label="ブロックを追加"
        value=""
        onChange={(e) => {
          insert(e.target.value);
          e.target.value = '';
        }}
        className="h-8 text-sm border border-orange-400 rounded px-1 bg-orange-50 font-bold text-orange-800"
      >
        <option value="">＋ ブロックを追加</option>
        <option value="image">画像</option>
        <option value="table">表（3×3・見出し行つき）</option>
        <option value="button">リンクボタン</option>
        <optgroup label="ボックス">
          {BOX_VARIANTS.map((v) => (
            <option key={v.key} value={`box:${v.key}`}>{v.label}ボックス</option>
          ))}
        </optgroup>
        <optgroup label="吹き出し">
          {BALLOON_PRESETS.map((p) => (
            <option key={`${p.key}-l`} value={`balloon:${p.key}:left`}>{p.label}（左）</option>
          ))}
          {BALLOON_PRESETS.map((p) => (
            <option key={`${p.key}-r`} value={`balloon:${p.key}:right`}>{p.label}（右）</option>
          ))}
        </optgroup>
        <option value="hr">区切り線</option>
        {MAGAZINE_AFFILIATES.map((svc) => (
          <optgroup key={svc.key} label={`広告（PR）：${svc.name}`}>
            {AFFILIATE_FORMATS.map((f) => (
              <option key={f.key} value={`aff:${svc.key}:${f.key}`}>{svc.name}｜{f.label}</option>
            ))}
          </optgroup>
        ))}
        {adCatalog.map((svc) => (
          <optgroup
            key={svc.key}
            label={`広告（PR）：${svc.adminLabel ?? svc.name}${svc.status === 'live' ? '' : `（${EXTERNAL_AD_STATUS_LABEL[svc.status]}・本番では非表示）`}`}
          >
            {AFFILIATE_FORMATS.map((f) => (
              <option key={f.key} value={`aff:${svc.key}:${f.key}`}>{svc.adminLabel ?? svc.name}｜{f.label}</option>
            ))}
          </optgroup>
        ))}
      </select>
      <Sep />
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={onImportMarkdown}
        className="h-8 px-2 text-sm rounded border border-slate-400 bg-white hover:bg-slate-100 font-bold"
      >
        Markdown 取り込み
      </button>
      {s.inTable && (
        <>
          <Sep />
          <span className="text-xs text-slate-500">表:</span>
          <Btn label="下に行を追加" onClick={() => chain().addRowAfter().run()}>行＋</Btn>
          <Btn label="右に列を追加" onClick={() => chain().addColumnAfter().run()}>列＋</Btn>
          <Btn label="行を削除" onClick={() => chain().deleteRow().run()}>行−</Btn>
          <Btn label="列を削除" onClick={() => chain().deleteColumn().run()}>列−</Btn>
          <Btn label="見出し行の切り替え" onClick={() => chain().toggleHeaderRow().run()}>見出し行</Btn>
          <Btn label="見出し列の切り替え" onClick={() => chain().toggleHeaderColumn().run()}>見出し列</Btn>
          <Btn label="表を削除" onClick={() => chain().deleteTable().run()}>表を削除</Btn>
        </>
      )}
    </div>
  );
}
