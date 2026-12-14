// ブロック（画像・表・ボックス・吹き出し・区切り線）の挿入位置を決める。
// カーソルが表・ボックス・リストなどの中にあるとき、そのまま挿入すると ProseMirror が入れ物を分割してしまう
// （表の途中に画像が入って表が2つになる等）ため、最上位のブロックの直後に挿入する。
// ただし、ボックスの中への画像の挿入はボックスの中に入れる（ボックスは画像を含められる）。
// 広告ブロックは文章の途中で段落を分けないよう、カーソルのある最上位のブロックの直後に入れる（空の段落にいるときはその位置）。
import type { Editor, JSONContent } from '@tiptap/react';

export function insertBlock(editor: Editor, content: JSONContent): void {
  const { $from } = editor.state.selection;
  const top = $from.depth >= 1 ? $from.node(1) : null;
  const insideContainer = $from.depth > 1 && top !== null;
  const imageIntoBox = content.type === 'mzImage' && top?.type.name === 'mzBox' && $from.depth === 2;
  if (content.type === 'mzAffiliate' && top && $from.depth >= 1) {
    const emptyParagraph = top.type.name === 'paragraph' && top.content.size === 0;
    editor.chain().focus().insertContentAt(emptyParagraph ? { from: $from.before(1), to: $from.after(1) } : $from.after(1), content).run();
    return;
  }
  if (!insideContainer || imageIntoBox) {
    editor.chain().focus().insertContent(content).run();
    return;
  }
  const after = $from.after(1);
  editor.chain().focus().insertContentAt(after, content).run();
}
