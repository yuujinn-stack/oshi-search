import { describe, expect, it } from 'vitest';
import { unknownTemplateForThisScreen } from '../template-support';

// 2026-12-02 時点で本番の Worker が報告しているテンプレート（入力の種類ごと。入力の種類なしのテンプレートはこの判定の対象外）
const REPORTED: Record<string, string[]> = {
  'oshi-vod-compare-persons': ['oshi-vod-compare-v1', 'oshi-vod-compare-intro-v1'],
  'oshi-card-selection': ['oshi-card-intro-v1'],
  'oshi-sonkamo-target': ['oshi-sonkamo-v1'],
  'oshi-follow-reel': ['follow_three_works', 'follow_hidden_works', 'follow_career_timeline', 'follow_weekly_schedule', 'follow_role_gap', 'follow_new_release_backcatalog', 'follow_new_streaming', 'follow_streaming_ending', 'follow_weekend_watch', 'follow_genre_breakdown'],
  'oshi-registered-groups': ['registered_groups_all', 'registered_groups_male', 'registered_groups_female', 'registered_groups_other', 'registered_groups_progress', 'story_registered_groups_all', 'story_registered_groups_male', 'story_registered_groups_female', 'story_registered_groups_other', 'story_registered_groups_future'],
  'oshi-site-reel': ['site_person_search', 'site_group_member_search', 'site_work_cast_search', 'site_three_person_search', 'site_live_search_demo', 'site_subscription_diagnosis', 'site_shopping_diagnosis', 'site_photobook_search', 'site_fan_card_demo', 'site_vod_service_search', 'site_bf_goods', 'site_bf_live', 'site_bf_shopping', 'site_live_history', 'site_goods_pick', 'site_goods_discovery'],
  'oshi-media-reel': ['OSHI_GENERAL_01', 'OSHI_GENERAL_02', 'OSHI_GENERAL_03', 'OSHI_GENERAL_04', 'OSHI_GROUP_05', 'OSHI_GENERAL_06', 'OSHI_GENERAL_07', 'OSHI_GENERAL_08', 'OSHI_GENERAL_09', 'OSHI_GROUP_10', 'OSHI_GROUP_09'],
};

describe('unknownTemplateForThisScreen（管理画面が扱えないテンプレートの判定）', () => {
  it('本番の Worker が報告している全テンプレート（D・A・B を含む）は、この画面で扱える', () => {
    for (const [kind, ids] of Object.entries(REPORTED)) {
      for (const id of ids) expect(unknownTemplateForThisScreen(kind, id), `${kind} / ${id}`).toBe(false);
    }
  });

  it('入力の種類を知っていても、テンプレートID を知らなければ再読み込みを求める（人物選択に落とさない）', () => {
    expect(unknownTemplateForThisScreen('oshi-site-reel', 'site_future_template')).toBe(true);
    expect(unknownTemplateForThisScreen('oshi-follow-reel', 'follow_future')).toBe(true);
    expect(unknownTemplateForThisScreen('oshi-registered-groups', 'registered_future')).toBe(true);
    expect(unknownTemplateForThisScreen('oshi-media-reel', 'OSHI_FUTURE_99')).toBe(true);
  });

  it('知らない入力の種類は従来どおり再読み込みを求める', () => {
    expect(unknownTemplateForThisScreen('oshi-future-kind', 'x')).toBe(true);
  });
});
