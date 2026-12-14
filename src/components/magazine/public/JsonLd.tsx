// 構造化データ（JSON-LD）。jsonLdString() で < > & 等をエスケープしてから埋め込む（記事タイトル等に </script> があっても安全）。
import { jsonLdString } from '@/lib/magazine/seo';

export default function JsonLd({ data }: { data: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(data) }} />;
}
