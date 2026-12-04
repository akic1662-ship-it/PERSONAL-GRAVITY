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

export function track(lyricId: string, songTitle: string, artist: string, originalNote: string, language: TrackCredit['language'] = 'en'): TrackCredit {
  return { lyricId, songTitle, artist, language, lyricExcerpt: null, sourceCredit: `${artist} · ${songTitle}`, rightsStatus: 'unlicensed', originalNote }
}
