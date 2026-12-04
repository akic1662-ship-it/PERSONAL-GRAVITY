export const RELATIONSHIP_COPY_V4 = {
  BINARY_RESONANCE: ['双核共振', '你们拥有不同的世界，却被相似的东西吸引。', '你们在一些根本问题上有着相近的优先级。你们未必喜欢相同的事情，却容易理解对方为什么在意某些东西。'],
  COMPLEMENTARY_ORBITS: ['互补双星', '你们拥有不同的力量，却可能让彼此看到更大的世界。', '一个人带来新的视角，另一个人提供不同的力量。你们有机会从彼此身上看到自己原本没有抵达的地方。'],
  CROSSING_ORBITS: ['交错轨道', '你们的轨道会相遇，却不总是朝同一个方向延伸。', '你们可能拥有明显的吸引力，但对于亲密、独立、稳定、变化或未来方向，可能有不同的期待。'],
  PARALLEL_UNIVERSES: ['平行宇宙', '你们拥有各自完整的世界，却仍然能够在某些地方相遇。', '你们不一定有很多相同的需求，也不一定需要互相改变。彼此可以保留自己的运行方式，在需要的时候建立联系。'],
} as const
export const RELATIONSHIP_METRIC_COPY_V4 = {
  resonance: '你们的宇宙存在相似的引力中心。有些事情，你们甚至不需要解释太多，就能理解彼此为什么在意。',
  complement: '你们并不需要追逐同样的东西。一个人带来新的视角，另一个人提供不同的力量。你们有机会从彼此身上看到自己原本没有抵达的地方。',
  tension: '你们可能在某些事情上彼此吸引，却在真正重要的选择上拥有不同的答案。一个人想要靠近，另一个人可能更需要空间。',
  sharedOrbit: '你们的经历和性格不必完全相同，但在某些未来期待上，正在朝相似的方向靠近。',
} as const
export const RELATIONSHIP_CONTEXT_COPY_V4 = {
  ROMANTIC: '你走过自己的轨道，而我恰好经过你的星海。',
  FRIENDSHIP: '我们有各自的世界，却总能在某些地方相遇。',
  CREATIVE: '你看见我没有抵达的地方，我看见你尚未发现的方向。',
} as const
export type RelationshipTypeV4 = keyof typeof RELATIONSHIP_COPY_V4
