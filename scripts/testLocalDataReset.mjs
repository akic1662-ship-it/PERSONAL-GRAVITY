import assert from 'node:assert/strict'
import { clearPersonalGravityData } from '../public/clear-data.js'
class Storage {
  constructor(data) { this.data = new Map(Object.entries(data)) }
  get length() { return this.data.size }
  key(index) { return [...this.data.keys()][index] ?? null }
  getItem(key) { return this.data.get(key) ?? null }
  removeItem(key) { this.data.delete(key) }
}
const local = new Storage({
  pg_atlas21_session: 'answers', pg_atlas21_song_x: 'song', pg_atlas21_pairing_owner_x: 'token',
  pg_pairing_v1_participant_x: 'token', pg_v1_personal_archive: 'old',
  pg_v4_classification_x: 'old', 'pg_questionnaire_4.0_normal': 'old',
  'other-app': 'keep', pg_intro_seen_v1: '1', pg_v1_personal_archive_other_app: 'keep',
})
const session = new Storage({ pg_atlas21_favorites_x: 'favorites', 'unrelated-theme': 'dark' })
assert.equal(clearPersonalGravityData([local, session]), 8)
for (const key of ['other-app', 'pg_intro_seen_v1', 'pg_v1_personal_archive_other_app']) assert.notEqual(local.getItem(key), null)
assert.equal(session.getItem('unrelated-theme'), 'dark')
assert.equal(clearPersonalGravityData([local, session]), 0)
console.log('PASS explicit local reset removes business records and credentials, preserves unrelated data and UI preferences, and is idempotent')
