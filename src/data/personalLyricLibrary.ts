import type { SignatureV4 } from './cosmicSignatureCopyV4'

import { track, type TrackCredit } from './lyricTrack'

export const PERSONAL_LYRIC_LIBRARY = {
  ONE_TRUE_CENTER: [
    track('personal.center.faye', '执迷不悔', '王菲', '我把决定权留给内心最清楚的那个声音。', 'zh'),
    track('personal.center.sinatra', 'My Way', 'Frank Sinatra', '走过的每个弯道，都有我亲自作出的选择。'),
  ],
  DOUBLE_GRAVITY: [
    track('personal.double.mitchell', 'Both Sides Now', 'Joni Mitchell', '两股牵引同时存在，也可以各有位置。'),
    track('personal.double.bowie', 'Changes', 'David Bowie', '改变发生时，我让内心的两种答案都留下来。'),
  ],
  MANY_BODY_THEORY: [
    track('personal.many.dylan', 'I Contain Multitudes', 'Bob Dylan', '那些彼此不同的我，共用同一个宇宙。'),
    track('personal.many.moby', 'We Are All Made of Stars', 'Moby', '每一种微小的牵引，都能改变整体的路径。'),
  ],
  DEEP_WELL: [
    track('personal.well.mayer', 'Gravity', 'John Mayer', '越值得停留的地方，越能改变我离开时的方向。'),
    track('personal.well.radiohead', 'How to Disappear Completely', 'Radiohead', '在外界安静下来之后，我才听见自己为何停留。'),
  ],
  OFF_AXIS: [
    track('personal.axis.radiohead', 'Creep', 'Radiohead', '偏离熟悉的路线之后，我开始看见自己的方向。'),
    track('personal.axis.bowie', 'Space Oddity', 'David Bowie', '断开旧坐标的那一刻，我重新辨认自己的位置。'),
  ],
  SPIRAL_FIELD: [
    track('personal.spiral.mitchell', 'The Circle Game', 'Joni Mitchell', '再到同一个路口时，我已经知道了上次不知道的事。'),
    track('personal.spiral.floyd', 'Time', 'Pink Floyd', '相似的轨迹经过不同的时间，也经过不同的我。'),
  ],
  DEEP_DRIFT: [
    track('personal.drift.beatles', 'Across the Universe', 'The Beatles', '我愿意让还没回答的问题陪我走一段。'),
    track('personal.drift.beachhouse', 'Space Song', 'Beach House', '有些方向会在留出空白以后才慢慢显现。'),
  ],
  CHAOTIC_ATTRACTOR: [
    track('personal.chaos.chenli', '易燃易爆炸', '陈粒', '不同的愿望一起发声，我开始听出各自的位置。', 'zh'),
    track('personal.chaos.florence', 'Shake It Out', 'Florence + The Machine', '我给每一股牵引留了出口，下一步终于能动起来。'),
  ],
} satisfies Record<SignatureV4, TrackCredit[]>

export function personalTracks(signature: SignatureV4) {
  return PERSONAL_LYRIC_LIBRARY[signature].map(song => ({ ...song, signature }))
}
