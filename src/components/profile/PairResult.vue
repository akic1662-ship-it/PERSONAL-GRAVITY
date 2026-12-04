<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import PairUniverse from './PairUniverse.vue'
import { PAIR_STYLES, pairPullName, relationshipQuote, type Connection, type Invitation, type PairStyle } from '../../engine/profile/pairing'
import { PAIR_METRICS, pairPoster } from '../../engine/rendering/pairUniverse'
const props = defineProps<{ invitation: Invitation; connection: Connection }>()
const nameA = ref(props.invitation.nickname)
const nameB = ref(props.connection.nickname)
const style = ref<PairStyle>('FRIENDSHIP')
const names = computed(() => [nameA.value.trim() || props.invitation.nickname, nameB.value.trim() || props.connection.nickname] as const)
const message = ref('')
const busy = ref(false)
const file = shallowRef<File | null>(null)
const supportsShare = computed(() => Boolean(file.value && navigator.canShare?.({ files: [file.value] }) && navigator.share))

// Encode ahead of the click so Web Share keeps its transient user activation.
watch([names, style, () => props.connection.relationshipId, () => props.connection.relationship.modelVersion], (_, __, onCleanup) => {
  file.value = null
  message.value = ''
  let stale = false
  const timer = window.setTimeout(async () => {
    try {
      const blob = await pairPoster(props.invitation, props.connection, names.value, style.value)
      if (!stale) file.value = new File([blob], `${props.connection.relationshipId}.png`, { type: 'image/png' })
    } catch {
      if (!stale) message.value = '无法生成双人 PNG。'
    }
  }, 150)
  onCleanup(() => { stale = true; window.clearTimeout(timer) })
}, { immediate: true })

async function save(share: boolean) {
  const current = file.value
  if (busy.value || !current) return
  busy.value = true
  message.value = ''
  try {
    if (share && supportsShare.value) {
      await navigator.share({ files: [current], title: 'PERSONAL GRAVITY' })
    } else {
      const url = URL.createObjectURL(current)
      const link = document.createElement('a')
      link.href = url
      link.download = current.name
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    }
  } catch (error) {
    if (!(error instanceof DOMException && error.name === 'AbortError')) message.value = '无法保存或分享这张卡。请尝试保存 PNG。'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <article class="pair-result">
    <p class="pair-kicker">RELATIONSHIP PORTRAIT · {{ connection.relationshipId }}</p>
    <h3>{{ names[0] }} × {{ names[1] }}</h3>
    <p>{{ connection.relationship.type }} · 综合关系指数 <strong>{{ connection.relationship.index }}</strong> / 100</p>
    <PairUniverse :invitation="invitation" :connection="connection" />
    <dl class="pair-metrics">
      <div v-for="[key, label, zh] in PAIR_METRICS" :key="key">
        <dt>{{ label }} · {{ zh }}</dt><dd>{{ connection.relationship.metrics[key] }}</dd>
      </div>
    </dl>
    <p>共振线索 · {{ connection.relationship.metrics.resonance > 0 ? pairPullName(connection.relationship.resonancePull) : '分布重叠有限' }}</p>
    <template v-if="connection.relationship.complements.some(Boolean)">
      <p v-for="(pull, from) in connection.relationship.complements" :key="from">
        <template v-if="pull">互补线索 · {{ names[from] }} 在「{{ pairPullName(pull) }}」上的投入或优先选择，呼应 {{ names[1 - from] }} 想靠近的方向。</template>
      </p>
    </template>
    <p v-else>互补方向 · 当前答题线索尚未显示明确的相互支持方向。</p>
    <p v-if="connection.relationship.sharedPull">共同轨道 · {{ pairPullName(connection.relationship.sharedPull) }}</p>
    <p v-else>共同轨道 · 当前回答没有一致的优先方向。</p>
    <ul v-if="connection.relationship.tensions.length">
      <li v-for="item in connection.relationship.tensions" :key="item">{{ item }}</li>
    </ul>
    <p v-else>当前回答没有呈现出明确的引力张力。</p>
    <p class="pair-note">指数反映这次答题中的引力线索，不代表现实关系成功概率。</p>
    <div class="pair-fields">
      <label>邀请者海报昵称<input v-model="nameA" maxlength="24" /></label>
      <label>参与者海报昵称<input v-model="nameB" maxlength="24" /></label>
      <label>分享卡风格<select v-model="style"><option v-for="item in PAIR_STYLES" :key="item">{{ item }}</option></select></label>
    </div>
    <blockquote>{{ relationshipQuote(connection.relationship, style) }}</blockquote>
    <div class="pair-actions">
      <button type="button" :disabled="busy || !file" @click="save(false)">保存双人 PNG</button>
      <button v-if="supportsShare" type="button" :disabled="busy || !file" @click="save(true)">分享双人卡</button>
    </div>
    <p v-if="message" role="alert">{{ message }}</p>
  </article>
</template>

<style scoped>
.pair-result { display:grid; gap:12px; min-width:0; padding:16px; border:1px solid var(--hairline); border-radius:var(--radius-md); font-size:13px; line-height:1.6; }
.pair-result h3 { font-size:22px; overflow-wrap:anywhere; }
.pair-result ul { padding-inline-start:20px; }
.pair-result blockquote { color:var(--ink-accent); margin:0; }
.pair-kicker,.pair-note { font-size:11px; color:var(--ink-secondary); overflow-wrap:anywhere; }
.pair-metrics,.pair-fields { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr)); gap:10px; }
.pair-metrics div { display:flex; align-items:center; justify-content:space-between; gap:6px; padding:8px; border:1px solid var(--hairline); }
.pair-metrics dt { font:10px var(--font-mono); }
.pair-metrics dd { color:var(--ink-accent); margin:0; }
.pair-fields label { display:grid; gap:4px; min-width:0; }
.pair-fields input,.pair-fields select,.pair-actions button { min-width:0; min-height:42px; border:1px solid var(--hairline); border-radius:6px; background:#11151d; color:inherit; padding:6px 10px; }
.pair-actions { display:flex; flex-wrap:wrap; gap:8px; }
</style>
