// 見出しに安定した id（h-xxxx）を付ける Tiptap 拡張。目次・ページ内リンクのアンカーが編集でずれないようにする。
// - id が無い見出し・重複した id（見出しの分割・コピー）には新しい id を付ける。既存の id は変えない
// - サーバー側の validateArticleContent() も同じ規則で補うが、エディターで先に付けておくことで保存のたびに id が変わるのを防ぐ
import { Extension } from '@tiptap/react';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { newHeadingId } from '@/lib/magazine/content-schema';

const ID_RE = /^h-[a-z0-9]{4,16}$/;

export const HeadingIds = Extension.create({
  name: 'mzHeadingIds',
  addGlobalAttributes() {
    return [
      {
        types: ['heading'],
        attributes: {
          id: {
            default: null,
            keepOnSplit: false,
            parseHTML: (el) => {
              const v = el.getAttribute('id');
              return v && ID_RE.test(v) ? v : null;
            },
            renderHTML: (attrs) => (attrs.id ? { id: attrs.id } : {}),
          },
        },
      },
    ];
  },
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('mzHeadingIds'),
        appendTransaction: (transactions, _oldState, state) => {
          if (!transactions.some((t) => t.docChanged)) return null;
          const seen = new Set<string>();
          const tr = state.tr;
          let changed = false;
          state.doc.descendants((node, pos) => {
            if (node.type.name !== 'heading') return;
            let id = typeof node.attrs.id === 'string' && ID_RE.test(node.attrs.id) ? node.attrs.id : null;
            if (!id || seen.has(id)) {
              do id = newHeadingId(); while (seen.has(id));
              tr.setNodeMarkup(pos, undefined, { ...node.attrs, id });
              changed = true;
            }
            seen.add(id);
          });
          return changed ? tr.setMeta('addToHistory', false) : null;
        },
      }),
    ];
  },
});
