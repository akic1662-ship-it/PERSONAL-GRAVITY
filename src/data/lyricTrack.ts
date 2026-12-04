export interface TrackCredit {
  lyricId: string
  songTitle: string
  artist: string
  language: 'zh' | 'en'
  lyricExcerpt: string | null
  sourceCredit: string
  rightsStatus: 'unlicensed' | 'licensed'
  originalNote: string
}

export function track(lyricId: string, songTitle: string, artist: string, originalNote: string, lyricExcerpt: string, language: TrackCredit['language'] = 'en'): TrackCredit {
  return { lyricId, songTitle, artist, language, lyricExcerpt, sourceCredit: `${artist} · ${songTitle}`, rightsStatus: 'licensed', originalNote }
}
