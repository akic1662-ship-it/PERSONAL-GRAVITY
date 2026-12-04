import type { PairStyle, Relationship } from './pairing'
import { RELATIONSHIP_CONTEXT_COPY_V4, RELATIONSHIP_COPY_V4, type RelationshipTypeV4 } from '../../data/gravityRelationshipCopyV4'
import { relationshipTrack } from '../../data/relationshipLyricLibrary'
import { displayTrackText } from './lyricSelectionV4'

const presentationIds: Record<Relationship['type'], RelationshipTypeV4> = {
  同频共振: 'BINARY_RESONANCE', 互补双星: 'COMPLEMENTARY_ORBITS',
  双向牵引: 'CROSSING_ORBITS', 交会轨道: 'PARALLEL_UNIVERSES',
}

export function matchRelationshipCopyV4(relationship: Relationship, context: PairStyle) {
  const typeId = presentationIds[relationship.type]
  const [title, headline, description] = RELATIONSHIP_COPY_V4[typeId]
  const song = relationshipTrack(context, typeId)
  return { typeId, title, headline, description, quote: RELATIONSHIP_CONTEXT_COPY_V4[context], song, note: displayTrackText(song) }
}
