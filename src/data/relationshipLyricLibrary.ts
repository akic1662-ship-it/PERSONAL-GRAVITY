import { track } from './lyricTrack'
import type { RelationshipTypeV4 } from './gravityRelationshipCopyV4'

export const RELATIONSHIP_LYRIC_LIBRARY = {
  ROMANTIC: [
    track('pair.romantic.faye-eason', '因为爱情', '王菲、陈奕迅', '我还记得，我们是什么时候开始向彼此靠近的。', 'zh'),
    track('pair.romantic.u2', 'Two Hearts Beat as One', 'U2', '我们有各自的节奏，也有同时想向前的时刻。'),
    track('pair.romantic.elvis', "Can't Help Falling in Love", 'Elvis Presley', '和你相遇以后，我在原来的方向之外多了一种期待。'),
  ],
  FRIENDSHIP: [
    track('pair.friendship.lauper', 'Time After Time', 'Cyndi Lauper', '即使日常各有方向，我也找得到和你说话的路。'),
    track('pair.friendship.beatles', 'With a Little Help from My Friends', 'The Beatles', '你帮我走过的一小段路，我已经记了很久。'),
  ],
  CREATIVE: [
    track('pair.creative.bowie', 'Heroes', 'David Bowie', '有些大胆的事，是我们一起开始才变得可能。'),
    track('pair.creative.beatles', 'With a Little Help from My Friends', 'The Beatles', '我的草稿到了你手里，得到了我意想不到的下一步。'),
    track('pair.creative.moby', 'We Are All Made of Stars', 'Moby', '两种不同的视角，让我们看见了原先看不见的部分。'),
  ],
} as const

const trackOffset: Record<RelationshipTypeV4, number> = {
  BINARY_RESONANCE: 0, COMPLEMENTARY_ORBITS: 1, CROSSING_ORBITS: 2, PARALLEL_UNIVERSES: 3,
}

export function relationshipTrack(context: keyof typeof RELATIONSHIP_LYRIC_LIBRARY, type: RelationshipTypeV4) {
  const pool = RELATIONSHIP_LYRIC_LIBRARY[context]
  return pool[trackOffset[type] % pool.length]!
}
