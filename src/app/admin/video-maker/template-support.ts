import { OSHI_FOLLOW_INPUT_KIND, OSHI_MEDIA_INPUT_KIND, OSHI_REGISTERED_INPUT_KIND, OSHI_SITE_INPUT_KIND, TEMPLATE_INPUT_KINDS } from '@/lib/video-template-input';
import { isSiteTemplateId } from '@/lib/video-site-reel';
import { isMediaTemplateId } from '@/lib/video-media-reel';
import { isRegisteredTemplateId } from '@/lib/video-registered-groups';
import { isFollowTemplateId } from '@/lib/video-follow-reel';

/**
 * Worker が報告したテンプレートを、この管理画面のコードが扱えないか。
 * 入力の種類を知らない場合に加え、種類は知っていてもテンプレートID を知らない場合（開いたままの古い画面に新しいテンプレートが届いた）も true。
 * true のときは人物選択に落とさず、再読み込みを求める（人物選択のまま登録すると API に拒否される）。
 */
export function unknownTemplateForThisScreen(kind: string, templateId: string): boolean {
  if (!(TEMPLATE_INPUT_KINDS as readonly string[]).includes(kind)) return true;
  if (kind === OSHI_SITE_INPUT_KIND) return !isSiteTemplateId(templateId);
  if (kind === OSHI_FOLLOW_INPUT_KIND) return !isFollowTemplateId(templateId);
  if (kind === OSHI_REGISTERED_INPUT_KIND) return !isRegisteredTemplateId(templateId);
  if (kind === OSHI_MEDIA_INPUT_KIND) return !isMediaTemplateId(templateId);
  return false;
}
