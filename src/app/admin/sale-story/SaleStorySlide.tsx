'use client';

/**
 * セール告知ストーリーズ（1080×1920・1枚完結）の描画。プレビューは縮小表示、PNG は等倍のまま
 * src/app/admin/story-maker/png-export.ts（DOM → SVG foreignObject → canvas）で書き出す。
 * 書き出しは DOM を複製するため、スタイルはすべてインライン（Tailwind のクラスは使わない）。
 *
 * 共通の決まり
 * - Instagram の上部UI（〜250px）・返信欄（1650px〜）に文字・商品を置かない。左右は 72px 空ける
 * - リンクスタンプの位置（SALE_STORY_STICKER）は何も描かない（偽のボタン・枠は描かない）。ガイドは showGuide のときだけ
 * - 商品画像は白地の枠に object-fit: contain（縦横比を保ち、切らない・伸ばさない）。画像の上に文字を重ねない
 * - 価格・割引率は描かない。セール対象・価格は楽天市場で確認する旨の注記を必ず入れる。PR 表記を上部に
 * - 5テンプレートは背景・見出し・商品の見せ方を変える（①赤の全面＋白いカード／②グループ名の赤い帯＋白地／
 *   ③深紅の「棚」に並ぶコレクション／④クリーム地のギフト（ポラロイド風）／⑤終了日時の大きな枠）
 */

import type { CSSProperties, ReactNode } from 'react';
import {
  SALE_STORY_CTA_LINE,
  SALE_STORY_FEATURE_LINE,
  SALE_STORY_H,
  SALE_STORY_PR,
  SALE_STORY_PR_DETAIL,
  SALE_STORY_SAFE_BOTTOM,
  SALE_STORY_SAFE_TOP,
  SALE_STORY_SIDE,
  SALE_STORY_SITE_HOST,
  SALE_STORY_SITE_NAME,
  SALE_STORY_STICKER,
  SALE_STORY_W,
  type SaleStoryPalette,
  type SaleStoryTemplateId,
} from '@/lib/sale-story/config';
import { textUnits } from '@/lib/sale-story/core';

const W = SALE_STORY_W;
const H = SALE_STORY_H;
const SIDE = SALE_STORY_SIDE;
const INNER = W - SIDE * 2;
const GOTHIC = "'Hiragino Sans', 'Hiragino Kaku Gothic ProN', 'Noto Sans JP', 'Yu Gothic', 'Meiryo', sans-serif";
const MINCHO = "'Hiragino Mincho ProN', 'Yu Mincho', 'Noto Serif JP', serif";

export interface SaleStoryProduct {
  /** data: URL（サーバーで取得した商品画像・アップロードした画像）。無いときは未設定の枠（プレビューのみ。保存は管理画面で止める） */
  imageSrc: string | null;
  /** 種類（DVD・Blu-ray など） */
  kindLabel: string;
  /** グループ名（全体告知型で表示） */
  owner?: string;
  /** 画像の縦横比（幅/高さ）。配置の計算に使う（無ければ 1） */
  aspect?: number;
}

export interface SaleStorySlideData {
  templateId: SaleStoryTemplateId;
  palette: SaleStoryPalette;
  /** セール名称（空なら通常の商品紹介：セールの帯・終了日時を出さない） */
  saleName: string;
  /** 帯の文言（開催中！ など） */
  badge: string;
  /** 終了日時（無ければ出さない） */
  end: { date: string; time: string } | null;
  catchCopy: string;
  subCopy: string;
  /** グループ特化型：大きく出すグループ名 */
  groupName: string;
  products: SaleStoryProduct[];
  /** 全体告知型：商品の下にグループ名を出す */
  showOwner: boolean;
  note: string;
}

// ── 共通部品 ──────────────────────────────────────────────

function Frame({ children, background }: { children: ReactNode; background: string }) {
  return (
    <div
      data-story-frame
      style={{ position: 'relative', width: W, height: H, overflow: 'hidden', background, fontFamily: GOTHIC, color: '#FFFFFF', WebkitFontSmoothing: 'antialiased' }}
    >
      {children}
    </div>
  );
}

function Abs({ top, height, children, style, fit }: { top: number; height: number; children: ReactNode; style?: CSSProperties; fit?: string }) {
  return (
    <div data-fit-area={fit} style={{ position: 'absolute', left: SIDE, width: INNER, top, height, overflow: 'hidden', ...style }}>
      {children}
    </div>
  );
}

function Lines({ text }: { text: string }) {
  return <>{text.split('\n').map((l, i) => <span key={i} style={{ display: 'block', whiteSpace: 'nowrap' }}>{l || ' '}</span>)}</>;
}

const splitLines = (text: string) => text.split('\n').map((l) => l.trim()).filter(Boolean);

// ── 文字幅の測定（ブラウザの実際のフォントで測る。プレビューと PNG は同じブラウザで描くため一致する） ──
let measureCtx: CanvasRenderingContext2D | null | undefined;
/** text を font-size 100px で描いたときの幅（canvas が使えない環境では文字数からの見積もり） */
function width100(text: string, weight: number, family: string): number {
  if (typeof document !== 'undefined') {
    if (measureCtx === undefined) measureCtx = document.createElement('canvas').getContext('2d');
    if (measureCtx) {
      measureCtx.font = `${weight} 100px ${family}`;
      return measureCtx.measureText(text).width;
    }
  }
  return textUnits(text) * 100;
}
/** 各行が maxWidth に収まる文字サイズ（letterSpacing は1文字あたりの px） */
function fitSize(lines: string[], maxWidth: number, base: number, min: number, opts: { weight?: number; family?: string; letterSpacing?: number } = {}): number {
  const { weight = 900, family = GOTHIC, letterSpacing = 0 } = opts;
  let size = base;
  for (const l of lines) {
    const avail = maxWidth - letterSpacing * Array.from(l).length;
    const w = width100(l, weight, family);
    if (w > 0) size = Math.min(size, Math.floor((avail * 100) / w));
  }
  return Math.max(min, size);
}

/** 上部：PR 表記（左）とサイト名（右） */
function TopRow({ tone, palette }: { tone: 'dark' | 'light'; palette: SaleStoryPalette }) {
  const fg = tone === 'dark' ? '#FFFFFF' : palette.ink;
  return (
    <div style={{ position: 'absolute', left: SIDE, width: INNER, top: 262, height: 52, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <span style={{ display: 'inline-block', padding: '4px 14px', borderRadius: 8, background: tone === 'dark' ? '#FFFFFF' : palette.ink, color: tone === 'dark' ? palette.deep : '#FFFFFF', fontSize: 30, fontWeight: 900, lineHeight: 1.2, letterSpacing: 1 }}>
          {SALE_STORY_PR}
        </span>
        <span style={{ fontSize: 24, fontWeight: 700, color: fg, opacity: 0.92 }}>{SALE_STORY_PR_DETAIL}</span>
      </div>
      <SiteMark color={fg} accent={palette.accent} />
    </div>
  );
}

/** サイト名（ロゴ画像は無いため文字。虫めがねの印は CSS で描く） */
function SiteMark({ color, accent, size = 34 }: { color: string; accent: string; size?: number }) {
  const r = Math.round(size * 0.42);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <span style={{ position: 'relative', display: 'inline-block', width: r * 2 + 6, height: r * 2 + 6 }}>
        <span style={{ position: 'absolute', left: 0, top: 0, width: r * 2, height: r * 2, borderRadius: '50%', border: `${Math.max(4, Math.round(size / 8))}px solid ${accent}` }} />
        <span style={{ position: 'absolute', left: r * 1.6, top: r * 1.6, width: Math.round(size / 8) + 2, height: r, background: accent, borderRadius: 3, transform: 'rotate(-45deg)', transformOrigin: 'top center' }} />
      </span>
      <span style={{ fontSize: size, fontWeight: 900, color, letterSpacing: 1 }}>{SALE_STORY_SITE_NAME}</span>
    </div>
  );
}

/** 下部：注記 → 機能の一言 → CTA（↓）→ リンクスタンプの余白（何も描かない） */
function BottomBlock({ tone, palette, note, ctaColor }: { tone: 'dark' | 'light'; palette: SaleStoryPalette; note: string; ctaColor: string }) {
  const fg = tone === 'dark' ? '#FFFFFF' : palette.ink;
  return (
    <>
      <Abs top={1292} height={40} fit="note" style={{ textAlign: 'center' }}>
        <span style={{ fontSize: 24, fontWeight: 600, color: fg, opacity: 0.88, lineHeight: '40px', whiteSpace: 'nowrap' }}>{note}</span>
      </Abs>
      <Abs top={1340} height={54} fit="feature" style={{ textAlign: 'center' }}>
        <span style={{ fontSize: 40, fontWeight: 800, color: fg, lineHeight: '54px', whiteSpace: 'nowrap' }}>{SALE_STORY_FEATURE_LINE}</span>
      </Abs>
      <Abs top={1398} height={74} fit="cta" style={{ textAlign: 'center' }}>
        <span style={{ fontSize: 58, fontWeight: 900, color: ctaColor, lineHeight: '74px', whiteSpace: 'nowrap', letterSpacing: 1 }}>
          {SALE_STORY_CTA_LINE} <span style={{ display: 'inline-block', transform: 'translateY(2px)' }}>↓</span>
        </span>
      </Abs>
    </>
  );
}

/** ガイド（プレビューだけ。保存画像には入らない） */
function Guide() {
  const hatch = 'repeating-linear-gradient(45deg, rgba(0,0,0,0.28) 0 14px, rgba(255,255,255,0.18) 14px 28px)';
  const label: CSSProperties = { position: 'absolute', left: 0, right: 0, textAlign: 'center', fontSize: 30, fontWeight: 800, color: '#FFFFFF', textShadow: '0 2px 6px rgba(0,0,0,0.8)' };
  return (
    <>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: SALE_STORY_SAFE_TOP, background: hatch }}>
        <span style={{ ...label, bottom: 16 }}>Instagram の上部UI（文字を置かない）</span>
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: SALE_STORY_SAFE_BOTTOM, bottom: 0, background: hatch }}>
        <span style={{ ...label, top: 16 }}>返信欄（文字を置かない）</span>
      </div>
      <div style={{ position: 'absolute', left: 240, right: 240, top: SALE_STORY_STICKER.top, height: SALE_STORY_STICKER.bottom - SALE_STORY_STICKER.top, border: '5px dashed #00C2FF', borderRadius: 24, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <span style={{ fontSize: 30, fontWeight: 800, color: '#00C2FF', background: 'rgba(0,0,0,0.55)', padding: '4px 14px', borderRadius: 8 }}>リンクスタンプをここに置く</span>
      </div>
    </>
  );
}

// ── 商品の並べ方 ──────────────────────────────────────────

type CardStyle = 'card' | 'bordered' | 'shelf' | 'polaroid' | 'compact';

/** 画像のまわりの余白・ラベルの大きさ（スタイルごと） */
const CHROME: Record<CardStyle, { w: number; top: number; bottom: number }> = {
  card: { w: 28, top: 14, bottom: 66 },
  bordered: { w: 38, top: 19, bottom: 71 },
  compact: { w: 32, top: 16, bottom: 68 },
  polaroid: { w: 32, top: 16, bottom: 62 },
  shelf: { w: 12, top: 0, bottom: 66 },
};

/** 画像の縦横比（幅/高さ）。極端な値は抑える（細長い画像で他の商品が小さくならないように） */
export const clampAspect = (a: number | undefined) => (a && Number.isFinite(a) && a > 0 ? Math.min(1.9, Math.max(0.55, a)) : 1);

export interface ProductBox { x: number; y: number; imgW: number; imgH: number; cardW: number; cardH: number; row: number }

/**
 * 商品の配置（純粋関数）。各行は画像の高さをそろえ、縦横比に合わせて幅を決める（画像を切らない・伸ばさない・余白を最小に）。
 * 行の幅が足りるまで画像を大きくし、行の高さ（エリアの高さ）を超えるときは高さで止めて中央にそろえる。
 */
/** 行の分け方の候補（1行・2行）。画像がいちばん小さい商品の面積が最大になる分け方を使う */
function rowOptions(n: number, style: CardStyle): number[][] {
  if (style === 'compact' || n <= 2) return [[n]];
  const opts = [[n], [Math.ceil(n / 2), Math.floor(n / 2)]];
  if (n === 5) opts.push([2, 3]);
  return opts;
}

export function layoutProducts(aspects: number[], width: number, height: number, style: CardStyle, gap: number): ProductBox[] {
  let best: ProductBox[] = [];
  let bestScore = -1;
  for (const rows of rowOptions(aspects.length, style)) {
    const boxes = layoutRows(rows, aspects, width, height, style, gap);
    const score = Math.min(...boxes.map((b) => b.imgW * b.imgH));
    if (score > bestScore + 1) { best = boxes; bestScore = score; }
  }
  return best;
}

function layoutRows(rows: number[], aspects: number[], width: number, height: number, style: CardStyle, gap: number): ProductBox[] {
  const c = CHROME[style];
  const chromeH = c.top + c.bottom;
  const rowMaxH = (height - gap * (rows.length - 1)) / rows.length;
  const boxes: ProductBox[] = [];
  const rowHeights: number[] = [];
  let index = 0;
  const perRow = rows.map((count) => {
    const a = aspects.slice(index, index + count).map(clampAspect);
    index += count;
    const byWidth = (width - c.w * count - gap * (count - 1)) / a.reduce((n, x) => n + x, 0);
    const imgH = Math.floor(Math.min(byWidth, rowMaxH - chromeH));
    rowHeights.push(imgH + chromeH);
    return { a, imgH };
  });
  const total = rowHeights.reduce((n, h) => n + h, 0) + gap * (rows.length - 1);
  let y = Math.max(0, (height - total) / 2);
  index = 0;
  perRow.forEach(({ a, imgH }, r) => {
    const widths = a.map((x) => Math.floor(x * imgH) + c.w);
    const rowW = widths.reduce((n, w) => n + w, 0) + gap * (a.length - 1);
    let x = (width - rowW) / 2;
    widths.forEach((cardW, i) => {
      boxes.push({ x, y, imgW: cardW - c.w, imgH, cardW, cardH: imgH + chromeH, row: r });
      x += cardW + gap;
      index++;
    });
    y += rowHeights[r] + gap;
  });
  return boxes;
}

function ProductImage({ src, fit = 'center' }: { src: string | null; fit?: 'center' | 'bottom' }) {
  if (!src) {
    return (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#F1F1F1', color: '#9A9A9A', fontSize: 26, fontWeight: 700, border: '3px dashed #C8C8C8', borderRadius: 12 }}>
        画像未設定
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" style={{ display: 'block', width: '100%', height: '100%', objectFit: 'contain', objectPosition: fit === 'bottom' ? 'center bottom' : 'center' }} />;
}

function ProductGrid({ products, top, height, style, palette, showOwner, gap = 22 }: {
  products: SaleStoryProduct[];
  top: number;
  height: number;
  style: CardStyle;
  palette: SaleStoryPalette;
  showOwner: boolean;
  gap?: number;
}) {
  const boxes = layoutProducts(products.map((p) => p.aspect ?? 1), INNER, height, style, gap);
  const rowBottoms = new Map<number, number>();
  boxes.forEach((b) => rowBottoms.set(b.row, Math.max(rowBottoms.get(b.row) ?? 0, b.y + b.cardH)));
  return (
    <div data-products style={{ position: 'absolute', left: SIDE, width: INNER, top, height }}>
      {style === 'shelf' && [...rowBottoms.values()].map((bottom, i) => (
        <div key={`shelf${i}`} style={{ position: 'absolute', left: -24, right: -24, top: bottom - CHROME.shelf.bottom + 6, height: 10, borderRadius: 5, background: `linear-gradient(90deg, rgba(0,0,0,0), ${palette.accent} 12%, ${palette.accentLight} 50%, ${palette.accent} 88%, rgba(0,0,0,0))`, boxShadow: '0 10px 18px rgba(0,0,0,0.45)' }} />
      ))}
      {products.map((p, i) => (
        <ProductCard key={i} product={p} box={boxes[i]} style={style} palette={palette} showOwner={showOwner} tilt={style === 'polaroid' ? (i % 2 === 0 ? -2.2 : 2.2) : 0} />
      ))}
    </div>
  );
}

function ProductCard({ product, box, style, palette, showOwner, tilt }: {
  product: SaleStoryProduct;
  box: ProductBox;
  style: CardStyle;
  palette: SaleStoryPalette;
  showOwner: boolean;
  tilt: number;
}) {
  const c = CHROME[style];
  const ownerText = showOwner && product.owner ? product.owner : '';
  const labelText = ownerText || product.kindLabel;
  const labelSize = fitSize([labelText], box.cardW - 20, 30, 18, { weight: 800, family: style === 'polaroid' ? MINCHO : GOTHIC });
  const pos: CSSProperties = { position: 'absolute', left: box.x, top: box.y, width: box.cardW, height: box.cardH };
  const imgBox: CSSProperties = { position: 'absolute', left: c.w / 2, top: c.top, width: box.imgW, height: box.imgH };
  if (style === 'shelf') {
    // 棚：カードの背景なし。商品は棚の上に下揃え、種類のラベルは棚の下
    return (
      <div style={pos}>
        <div style={{ ...imgBox, boxShadow: '0 14px 22px rgba(0,0,0,0.55)', background: product.imageSrc ? '#FFFFFF' : undefined }}>
          <ProductImage src={product.imageSrc} fit="bottom" />
        </div>
        <div style={{ position: 'absolute', left: -10, right: -10, bottom: 0, height: 40, textAlign: 'center', fontSize: labelSize, fontWeight: 800, color: palette.accentLight, lineHeight: '40px', whiteSpace: 'nowrap', overflow: 'hidden' }}>{labelText}</div>
      </div>
    );
  }
  if (style === 'polaroid') {
    return (
      <div style={{ ...pos, background: '#FFFFFF', boxShadow: '0 14px 26px rgba(60,20,10,0.28)', transform: `rotate(${tilt}deg)`, borderRadius: 6 }}>
        <div style={imgBox}><ProductImage src={product.imageSrc} /></div>
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 8, height: 44, textAlign: 'center', fontFamily: MINCHO, fontSize: labelSize, fontWeight: 800, color: palette.primary, lineHeight: '44px', whiteSpace: 'nowrap', overflow: 'hidden' }}>{labelText}</div>
      </div>
    );
  }
  const bw = style === 'bordered' ? 5 : style === 'compact' ? 4 : 0;
  const border = bw ? `${bw}px solid ${style === 'bordered' ? palette.primary : palette.accent}` : 'none';
  const labelBg = style === 'compact' ? palette.deep : palette.primary;
  return (
    <div style={{ ...pos, background: '#FFFFFF', borderRadius: 20, border, boxShadow: style === 'card' ? '0 14px 28px rgba(0,0,0,0.32)' : '0 8px 18px rgba(0,0,0,0.16)', overflow: 'hidden' }}>
      <div style={{ ...imgBox, left: c.w / 2 - bw, top: c.top - bw }}><ProductImage src={product.imageSrc} /></div>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 52, background: labelBg, textAlign: 'center', fontSize: labelSize, fontWeight: 800, color: '#FFFFFF', lineHeight: '52px', whiteSpace: 'nowrap', overflow: 'hidden', padding: '0 6px' }}>{labelText}</div>
    </div>
  );
}

// ── 見出し部品 ────────────────────────────────────────────

function Catch({ text, top, height, color, base, min = 52, font = GOTHIC, shadow, weight = 900 }: {
  text: string; top: number; height: number; color: string; base: number; min?: number; font?: string; shadow?: string; weight?: number;
}) {
  const lines = splitLines(text);
  const size = Math.max(min, Math.min(fitSize(lines, INNER - 8, base, min, { weight, family: font, letterSpacing: 1 }), Math.floor(height / (lines.length * 1.24))));
  const lh = Math.round(size * 1.24);
  const blockH = lh * lines.length;
  return (
    <Abs top={top} height={height} fit="catch" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
      <div style={{ fontFamily: font, fontSize: size, fontWeight: weight, color, lineHeight: `${lh}px`, letterSpacing: 1, textShadow: shadow, height: blockH }}>
        <Lines text={lines.join('\n')} />
      </div>
    </Abs>
  );
}

function SubCopy({ text, top, height, color, base = 46 }: { text: string; top: number; height: number; color: string; base?: number }) {
  const lines = splitLines(text);
  if (lines.length === 0) return null;
  const size = Math.max(26, Math.min(fitSize(lines, INNER - 8, base, 26, { weight: 800 }), Math.floor(height / (lines.length * 1.3))));
  return (
    <Abs top={top} height={height} fit="sub" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
      <div style={{ fontSize: size, fontWeight: 800, color, lineHeight: 1.3 }}><Lines text={lines.join('\n')} /></div>
    </Abs>
  );
}

/** セール名と状態・終了日時（1行目：セール名、2行目：［開催中！］12/11(金) 午前1:59まで） */
function SaleHeader({ data, top, nameColor, pillBg, pillFg, endColor, nameBase = 96 }: {
  data: SaleStorySlideData; top: number; nameColor: string; pillBg: string; pillFg: string; endColor: string; nameBase?: number;
}) {
  if (!data.saleName) {
    return (
      <Abs top={top} height={150} fit="sale" style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 40, fontWeight: 800, letterSpacing: 8, color: pillBg, lineHeight: '56px' }}>PICK UP</div>
        <div style={{ fontSize: 64, fontWeight: 900, color: nameColor, lineHeight: '84px' }}>推し活アイテム</div>
      </Abs>
    );
  }
  const nameSize = fitSize([data.saleName], INNER - 8, nameBase, 48, { letterSpacing: 2 });
  return (
    <Abs top={top} height={180} fit="sale" style={{ textAlign: 'center' }}>
      <div style={{ fontSize: nameSize, fontWeight: 900, color: nameColor, lineHeight: `${Math.round(nameSize * 1.12)}px`, letterSpacing: 2, whiteSpace: 'nowrap' }}>{data.saleName}</div>
      <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 18 }}>
        <span style={{ display: 'inline-block', padding: '2px 22px', borderRadius: 999, background: pillBg, color: pillFg, fontSize: 40, fontWeight: 900, lineHeight: '54px' }}>{data.badge}</span>
        {data.end && <span style={{ fontSize: 40, fontWeight: 800, color: endColor, lineHeight: '54px', whiteSpace: 'nowrap' }}>{data.end.date} {data.end.time}まで</span>}
      </div>
    </Abs>
  );
}

/** 光の装飾（文字に重ならない上端・角だけ。乱数は使わない） */
function Sparkles({ color, points }: { color: string; points: [number, number, number][] }) {
  return (
    <>
      {points.map(([x, y, s], i) => (
        <div key={i} style={{ position: 'absolute', left: x - s / 2, top: y - s / 2, width: s, height: s }}>
          <div style={{ position: 'absolute', left: s / 2 - s / 14, top: 0, width: s / 7, height: s, background: color, borderRadius: s }} />
          <div style={{ position: 'absolute', top: s / 2 - s / 14, left: 0, height: s / 7, width: s, background: color, borderRadius: s }} />
        </div>
      ))}
    </>
  );
}

// ── テンプレートごとの配置 ───────────────────────────────────

function GeneralSlide({ data }: { data: SaleStorySlideData }) {
  const p = data.palette;
  return (
    <Frame background={`radial-gradient(ellipse 90% 45% at 50% 18%, ${p.primary} 0%, ${p.primary} 45%, ${p.deep} 100%)`}>
      {/* 上から差す金の光（放射状の線） */}
      <div style={{ position: 'absolute', left: -200, right: -200, top: -520, height: 1400, background: `repeating-conic-gradient(from 0deg at 50% 50%, rgba(255,226,150,0.10) 0deg 6deg, rgba(255,226,150,0) 6deg 18deg)`, opacity: 0.9 }} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: H, background: `linear-gradient(180deg, rgba(0,0,0,0) 55%, ${p.deep} 100%)` }} />
      <Sparkles color={p.accentLight} points={[[112, 470, 30], [972, 456, 40]]} />
      <TopRow tone="dark" palette={p} />
      <SaleHeader data={data} top={326} nameColor="#FFFFFF" pillBg={p.accentLight} pillFg={p.deep} endColor={p.accentLight} />
      <div style={{ position: 'absolute', left: 300, right: 300, top: 512, height: 4, background: `linear-gradient(90deg, rgba(0,0,0,0), ${p.accent}, rgba(0,0,0,0))` }} />
      <Catch text={data.catchCopy} top={520} height={data.subCopy ? 172 : 220} color="#FFFFFF" base={data.subCopy ? 68 : 86} shadow={`0 6px 0 ${p.deep}`} />
      <SubCopy text={data.subCopy} top={692} height={50} color={p.accentLight} base={40} />
      <ProductGrid products={data.products} top={data.subCopy ? 756 : 762} height={data.subCopy ? 520 : 514} style="card" palette={p} showOwner={data.showOwner} />
      <BottomBlock tone="dark" palette={p} note={data.note} ctaColor={p.accentLight} />
    </Frame>
  );
}

function GroupSlide({ data }: { data: SaleStorySlideData }) {
  const p = data.palette;
  // キャッチコピーがグループ名で始まるときは、グループ名を大きく・続きを下に（1つの文として読める）
  const catchText = data.catchCopy;
  const startsWithGroup = !!data.groupName && catchText.startsWith(data.groupName);
  let rest = startsWithGroup ? catchText.slice(data.groupName.length).replace(/^\n/, '') : catchText;
  // 「ファン、」はグループ名の横に小さく続ける（「Snow Man ファン、」／「買い逃している商品ない？」）
  const suffixMatch = startsWithGroup ? /^(ファン、|ファンの皆さん、|推し、)\n?/.exec(rest) : null;
  const nameSuffix = suffixMatch ? suffixMatch[1] : '';
  if (suffixMatch) rest = rest.slice(suffixMatch[0].length);
  const SUFFIX_RATIO = 0.42;
  const groupLabel = data.groupName || '推し';
  const nameW100 = width100(groupLabel, 900, GOTHIC) + (nameSuffix ? width100(nameSuffix, 900, GOTHIC) * SUFFIX_RATIO + 12 : 0);
  const nameSize = Math.max(56, Math.min(140, Math.floor(((INNER - 8 - 2 * Array.from(groupLabel).length) * 100) / (nameW100 || 1))));
  return (
    <Frame background={p.paper}>
      {/* 上部の赤い帯（グループ名） */}
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 664, background: `linear-gradient(160deg, ${p.primary} 0%, ${p.primary} 55%, ${p.deep} 100%)` }} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 656, height: 8, background: `linear-gradient(90deg, ${p.accent}, ${p.accentLight}, ${p.accent})` }} />
      <div style={{ position: 'absolute', right: -160, top: 120, width: 520, height: 520, borderRadius: '50%', border: `3px solid rgba(255,226,150,0.25)` }} />
      <div style={{ position: 'absolute', left: -120, top: 400, width: 300, height: 300, borderRadius: '50%', border: `3px solid rgba(255,226,150,0.18)` }} />
      <TopRow tone="dark" palette={p} />
      <SaleHeader data={data} top={330} nameColor="#FFFFFF" pillBg={p.accentLight} pillFg={p.deep} endColor={p.accentLight} nameBase={68} />
      <Abs top={478} height={182} fit="group" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
        <div style={{ fontSize: nameSize, fontWeight: 900, color: '#FFFFFF', lineHeight: `${Math.round(nameSize * 1.12)}px`, whiteSpace: 'nowrap', letterSpacing: 2, textShadow: `0 6px 0 ${p.deep}` }}>
          {data.groupName || '推し'}
          {nameSuffix && <span style={{ fontSize: Math.round(nameSize * SUFFIX_RATIO), lineHeight: 1, letterSpacing: 0, marginLeft: 12, textShadow: `0 3px 0 ${p.deep}` }}>{nameSuffix}</span>}
        </div>
      </Abs>
      <Catch text={rest} top={684} height={data.subCopy ? 130 : 160} color={p.primary} base={startsWithGroup ? 80 : 72} />
      <SubCopy text={data.subCopy} top={818} height={46} color={p.ink} base={36} />
      <ProductGrid products={data.products} top={data.subCopy ? 878 : 866} height={data.subCopy ? 398 : 410} style="bordered" palette={p} showOwner={false} gap={18} />
      <BottomBlock tone="light" palette={p} note={data.note} ctaColor={p.primary} />
    </Frame>
  );
}

function CollectionSlide({ data }: { data: SaleStorySlideData }) {
  const p = data.palette;
  return (
    <Frame background={`linear-gradient(180deg, ${p.deep} 0%, #1C0306 70%, #120204 100%)`}>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 760, background: `radial-gradient(ellipse 70% 60% at 50% 30%, rgba(217,174,78,0.22), rgba(0,0,0,0) 70%)` }} />
      <div style={{ position: 'absolute', left: 40, right: 40, top: 236, bottom: 236, border: `2px solid rgba(217,174,78,0.55)`, borderRadius: 8 }} />
      <TopRow tone="dark" palette={p} />
      <Abs top={336} height={52} style={{ textAlign: 'center' }}>
        <span style={{ fontSize: 34, fontWeight: 800, letterSpacing: 14, color: p.accent, lineHeight: '52px' }}>COLLECTION</span>
      </Abs>
      {data.saleName ? (
        <Abs top={392} height={56} fit="sale" style={{ textAlign: 'center' }}>
          <span style={{ fontSize: fitSize([`${data.saleName} ${data.badge.replace(/！$/, '')}${data.end ? `｜${data.end.date} ${data.end.time}まで` : ''}`], INNER - 8, 38, 24, { weight: 800 }), fontWeight: 800, color: '#FFFFFF', lineHeight: '56px', whiteSpace: 'nowrap' }}>
            {data.saleName}<span style={{ color: p.accentLight }}> {data.badge.replace(/！$/, '')}</span>
            {data.end && <span style={{ color: p.accentLight }}>｜{data.end.date} {data.end.time}まで</span>}
          </span>
        </Abs>
      ) : null}
      <Catch text={data.catchCopy} top={466} height={200} color="#FFFFFF" base={84} />
      <SubCopy text={data.subCopy} top={672} height={56} color={p.accentLight} base={42} />
      <ProductGrid products={data.products} top={752} height={524} style="shelf" palette={p} showOwner={data.showOwner} gap={26} />
      <BottomBlock tone="dark" palette={p} note={data.note} ctaColor={p.accentLight} />
    </Frame>
  );
}

function RewardSlide({ data }: { data: SaleStorySlideData }) {
  const p = data.palette;
  return (
    <Frame background={`radial-gradient(circle at 1px 1px, rgba(217,174,78,0.35) 2px, rgba(0,0,0,0) 2.5px) 0 0 / 44px 44px, ${p.paper}`}>
      {/* ギフトのリボン（商品の後ろを横切る） */}
      <div style={{ position: 'absolute', left: 0, right: 0, top: 960, height: 84, background: p.primary, borderTop: `5px solid ${p.accent}`, borderBottom: `5px solid ${p.accent}` }} />
      <TopRow tone="light" palette={p} />
      {/* セールのタグ */}
      <div style={{ position: 'absolute', left: SIDE + 60, right: SIDE + 60, top: 330, height: 168, borderRadius: 28, background: `linear-gradient(135deg, ${p.primary}, ${p.deep})`, border: `4px solid ${p.accent}`, boxShadow: '0 10px 22px rgba(80,10,10,0.25)' }} />
      <SaleHeader data={data} top={346} nameColor="#FFFFFF" pillBg={p.accentLight} pillFg={p.deep} endColor={p.accentLight} nameBase={66} />
      <Sparkles color={p.accent} points={[[118, 410, 40], [962, 420, 34], [130, 560, 22], [950, 590, 26]]} />
      <Catch text={data.catchCopy} top={522} height={data.subCopy ? 180 : 210} color={p.primary} base={80} font={MINCHO} weight={800} />
      <SubCopy text={data.subCopy} top={702} height={50} color={p.ink} base={38} />
      <ProductGrid products={data.products} top={772} height={500} style="polaroid" palette={p} showOwner={data.showOwner} gap={30} />
      <BottomBlock tone="light" palette={p} note={data.note} ctaColor={p.primary} />
    </Frame>
  );
}

function LastChanceSlide({ data }: { data: SaleStorySlideData }) {
  const p = data.palette;
  return (
    <Frame background={`repeating-linear-gradient(135deg, ${p.primary} 0 46px, ${p.deep}22 46px 92px), ${p.primary}`}>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: H, background: `linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0) 50%, ${p.deep} 100%)` }} />
      <TopRow tone="dark" palette={p} />
      <Abs top={330} height={50} style={{ textAlign: 'center' }}>
        <span style={{ fontSize: 34, fontWeight: 900, letterSpacing: 12, color: p.accentLight, lineHeight: '50px' }}>LAST CHANCE</span>
      </Abs>
      <Catch text={data.catchCopy} top={384} height={196} color="#FFFFFF" base={88} shadow={`0 6px 0 ${p.deep}`} />
      {/* 終了日時の枠 */}
      <div data-fit-area="end" style={{ position: 'absolute', left: SIDE + 40, right: SIDE + 40, top: 594, height: 250, borderRadius: 32, background: '#FFFFFF', border: `6px solid ${p.accent}`, boxShadow: '0 16px 30px rgba(0,0,0,0.3)', textAlign: 'center', overflow: 'hidden' }}>
        {data.end ? (
          <>
            <div style={{ marginTop: 16, fontSize: 34, fontWeight: 900, color: p.primary, lineHeight: '42px', letterSpacing: 4 }}>終了日時</div>
            <div style={{ fontSize: 104, fontWeight: 900, color: p.ink, lineHeight: '110px', letterSpacing: 2 }}>{data.end.date}</div>
            <div style={{ marginTop: 2, fontSize: 50, fontWeight: 900, color: p.primary, lineHeight: '58px' }}>{data.end.time}まで</div>
          </>
        ) : (
          <div style={{ marginTop: 86, fontSize: 44, fontWeight: 800, color: '#999' }}>終了日時を入力してください</div>
        )}
      </div>
      <SubCopy text={data.subCopy} top={858} height={108} color="#FFFFFF" base={46} />
      <ProductGrid products={data.products} top={978} height={300} style="compact" palette={p} showOwner={data.showOwner} gap={18} />
      <BottomBlock tone="dark" palette={p} note={data.note} ctaColor={p.accentLight} />
    </Frame>
  );
}

export function SaleStorySlide({ data, showGuide }: { data: SaleStorySlideData; showGuide: boolean }) {
  const body = (() => {
    switch (data.templateId) {
      case 'general': return <GeneralSlide data={data} />;
      case 'group': return <GroupSlide data={data} />;
      case 'collection': return <CollectionSlide data={data} />;
      case 'reward': return <RewardSlide data={data} />;
      case 'lastchance': return <LastChanceSlide data={data} />;
    }
  })();
  if (!showGuide) return body;
  return (
    <div style={{ position: 'relative', width: W, height: H }}>
      {body}
      <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}><Guide /></div>
    </div>
  );
}

export function SaleStoryScaled({ width, children }: { width: number; children: ReactNode }) {
  const scale = width / W;
  return (
    <div style={{ width, height: H * scale, overflow: 'hidden', position: 'relative', borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.15)' }}>
      <div style={{ width: W, height: H, transform: `scale(${scale})`, transformOrigin: 'top left' }}>{children}</div>
    </div>
  );
}
