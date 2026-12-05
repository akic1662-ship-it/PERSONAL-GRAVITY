import type { TrackCredit } from './lyricTrack'
import type { RelationshipTypeV4 } from './gravityRelationshipCopyV4'

export const RELATIONSHIP_LYRIC_LIBRARY = {
  ROMANTIC: [
    {
      lyricId: 'pair.romantic.115a2330f8',
      songTitle: '克卜勒',
      artist: '孙燕姿',
      language: 'zh',
      lyricExcerpt: '藏在众多孤星之中，还是找得到你',
      sourceCredit: '孙燕姿 · 克卜勒',
      rightsStatus: 'licensed',
      originalNote:
        '整片银河皆在各自沉默地燃尽，唯有你穿过亿万光年的星尘，一眼辨认出我微弱的闪烁。',
    },
    {
      lyricId: 'pair.romantic.aed9101a5d',
      songTitle: 'Apocalypse',
      artist: 'Cigarettes After Sex',
      language: 'en',
      lyricExcerpt: 'Your lips, my lips, apocalypse',
      sourceCredit: 'Cigarettes After Sex · Apocalypse',
      rightsStatus: 'licensed',
      originalNote:
        '倘若下一秒群星倾颓、时空归于死寂，在你的潮汐里彻底沦陷，便是最温柔的末日。',
    },
    {
      lyricId: 'pair.romantic.58ff712d60',
      songTitle: 'Fade Into You',
      artist: 'Mazzy Star',
      language: 'en',
      lyricExcerpt: 'I want to hold the hand inside you',
      sourceCredit: 'Mazzy Star · Fade Into You',
      rightsStatus: 'licensed',
      originalNote:
        '世人只在尘埃表面擦肩，唯有我屏住呼吸，想触碰你藏在漫长沉默里的那双手。',
    },
  ],
  FRIENDSHIP: [
    {
      lyricId: 'pair.friendship.lauper',
      songTitle: 'Time After Time',
      artist: 'Cyndi Lauper',
      language: 'en',
      lyricExcerpt: 'If you fall, I will catch you, I’ll be waiting',
      sourceCredit: 'Cyndi Lauper · Time After Time',
      rightsStatus: 'licensed',
      originalNote:
        '即便我们在漫长的极夜里各自偏航，只要你发出一声微弱的讯号，我永远在旧坐标替你留灯。',
    },
    {
      lyricId: 'pair.friendship.ef4168c53c',
      songTitle: 'Somewhere Only We Know',
      artist: 'Keane',
      language: 'en',
      lyricExcerpt: 'Somewhere only we know',
      sourceCredit: 'Keane · Somewhere Only We Know',
      rightsStatus: 'licensed',
      originalNote:
        '尘世喧嚣得像一片随时坍缩的星云，好在我们之间，仍秘密保存着一处无人知晓的拉格朗日点。',
    },
  ],
  CREATIVE: [
    {
      lyricId: 'pair.creative.bowie',
      songTitle: 'Heroes',
      artist: 'David Bowie',
      language: 'en',
      lyricExcerpt: 'We can be heroes, just for one day',
      sourceCredit: 'David Bowie · Heroes',
      rightsStatus: 'licensed',
      originalNote:
        '独行时我们不过是两粒微弱的余烬，可当荒诞的念头迎面相撞，便足以照亮一整日的奇迹。',
    },
    {
      lyricId: 'pair.creative.0fd35ab9e6',
      songTitle: 'Echoes',
      artist: 'Pink Floyd',
      language: 'en',
      lyricExcerpt:
        'Strangers passing in the street, by chance two separate glances meet',
      sourceCredit: 'Pink Floyd · Echoes',
      rightsStatus: 'licensed',
      originalNote:
        '两束原无交集的光线在深空偶然擦肩，那一瞬荡开的回声，令我们辨认出彼此未竟的轮廓。',
    },
    {
      lyricId: 'pair.creative.moby',
      songTitle: 'We Are All Made of Stars',
      artist: 'Moby',
      language: 'en',
      lyricExcerpt: 'We are all made of stars',
      sourceCredit: 'Moby · We Are All Made of Stars',
      rightsStatus: 'licensed',
      originalNote:
        '你携来你的寒霜，我燃起我的烈火，碰撞的刹那，荒芜的真空里便诞生了一片崭新的星云。',
    },
  ],
} satisfies Record<'ROMANTIC' | 'FRIENDSHIP' | 'CREATIVE', TrackCredit[]>

const trackOffset: Record<RelationshipTypeV4, number> = {
  BINARY_RESONANCE: 0,
  COMPLEMENTARY_ORBITS: 1,
  CROSSING_ORBITS: 2,
  PARALLEL_UNIVERSES: 3,
}

export function relationshipTrack(
  context: keyof typeof RELATIONSHIP_LYRIC_LIBRARY,
  type: RelationshipTypeV4,
) {
  const pool = RELATIONSHIP_LYRIC_LIBRARY[context]
  return pool[trackOffset[type] % pool.length]!
}
