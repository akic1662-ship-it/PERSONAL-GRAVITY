<script setup lang="ts">
import { ref, watch } from 'vue'

export type EditorialNavTarget = 'home' | 'universe' | 'test' | 'portrait' | 'connections'

const props = defineProps<{
  active: EditorialNavTarget
  hasPortrait: boolean
  solid?: boolean
  cosmicId?: string | null
  connectionsCount?: number
}>()

const emit = defineEmits<{
  (e: 'navigate', target: EditorialNavTarget): void
  (e: 'open-poster'): void
}>()

const menuOpen = ref(false)

watch(
  () => props.active,
  () => {
    menuOpen.value = false
  },
)

function go(target: EditorialNavTarget): void {
  menuOpen.value = false
  emit('navigate', target)
}
</script>

<template>
  <header class="ed-nav" :class="{ solid: solid || menuOpen }">
    <div class="ed-nav-inner">
      <button
        id="nav-brand-home"
        type="button"
        class="ed-brand"
        aria-label="The Many Within Home"
        @click="go('home')"
      >
        <span class="brand-star" aria-hidden="true">✦</span>
        <span class="brand-wordmark">The <em>Many</em> Within</span>
        <span v-if="cosmicId" class="brand-cosmic-id desktop-only">{{ cosmicId }}</span>
      </button>

      <!-- Desktop Lightweight Editorial Links (No heavy capsule pills, No Developer Lab) -->
      <nav class="ed-links desktop-only" aria-label="Primary navigation">
        <button
          id="nav-universe"
          type="button"
          class="ed-nav-link"
          :class="{ active: active === 'universe' }"
          @click="go('universe')"
        >
          UNIVERSE
        </button>
        <button
          id="nav-test"
          type="button"
          class="ed-nav-link"
          :class="{ active: active === 'test' }"
          @click="go('test')"
        >
          TAKE TEST
        </button>
        <button
          id="nav-portrait"
          type="button"
          class="ed-nav-link"
          :class="{ active: active === 'portrait' }"
          @click="go('portrait')"
        >
          MY PORTRAIT
        </button>
        <button
          id="nav-connections"
          type="button"
          class="ed-nav-link"
          :class="{ active: active === 'connections' }"
          @click="go('connections')"
        >
          <span>COSMIC CONNECTIONS</span>
          <span v-if="connectionsCount && connectionsCount > 0" class="nav-count">
            {{ String(connectionsCount).padStart(2, '0') }}
          </span>
        </button>

        <span v-if="hasPortrait" class="nav-divider" aria-hidden="true" />
        <button
          v-if="hasPortrait"
          id="nav-save-poster"
          type="button"
          class="ed-nav-link accent"
          @click="emit('open-poster')"
        >
          POSTER ↗
        </button>
      </nav>

      <!-- Mobile Minimal Right Controls -->
      <div class="mobile-actions mobile-only">
        <button
          v-if="hasPortrait && active !== 'connections'"
          type="button"
          class="mobile-quick-link"
          @click="go('connections')"
        >
          联结
        </button>
        <button
          id="btn-mobile-nav-toggle"
          type="button"
          class="mobile-menu-btn"
          :aria-expanded="menuOpen"
          aria-label="Toggle navigation menu"
          @click="menuOpen = !menuOpen"
        >
          <span class="menu-line" :class="{ open: menuOpen }" />
          <span class="menu-line" :class="{ open: menuOpen }" />
        </button>
      </div>
    </div>

    <!-- Mobile Editorial Dropdown Drawer -->
    <Transition name="ed-menu-fade">
      <nav v-if="menuOpen" class="mobile-drawer mobile-only" aria-label="Mobile navigation">
        <button
          type="button"
          class="mobile-nav-item"
          :class="{ active: active === 'home' }"
          @click="go('home')"
        >
          <span class="m-num">00</span>
          <span class="m-label">HOME</span>
          <span class="m-zh">首页观测台</span>
        </button>
        <button
          type="button"
          class="mobile-nav-item"
          :class="{ active: active === 'universe' }"
          @click="go('universe')"
        >
          <span class="m-num">01</span>
          <span class="m-label">UNIVERSE</span>
          <span class="m-zh">宇宙全屏观测</span>
        </button>
        <button
          type="button"
          class="mobile-nav-item"
          :class="{ active: active === 'test' }"
          @click="go('test')"
        >
          <span class="m-num">02</span>
          <span class="m-label">TAKE TEST</span>
          <span class="m-zh">21 题引力探索</span>
        </button>
        <button
          type="button"
          class="mobile-nav-item"
          :class="{ active: active === 'portrait' }"
          @click="go('portrait')"
        >
          <span class="m-num">03</span>
          <span class="m-label">MY PORTRAIT</span>
          <span class="m-zh">个人内在画像</span>
        </button>
        <button
          type="button"
          class="mobile-nav-item"
          :class="{ active: active === 'connections' }"
          @click="go('connections')"
        >
          <span class="m-num">04</span>
          <span class="m-label">COSMIC CONNECTIONS</span>
          <span class="m-zh">双人引力与关系档案</span>
        </button>
      </nav>
    </Transition>
  </header>
</template>

<style scoped>
.ed-nav {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 38;
  padding-top: env(safe-area-inset-top);
  background: linear-gradient(180deg, rgba(8, 10, 15, 0.72) 0%, rgba(8, 10, 15, 0) 100%);
  border-bottom: 1px solid transparent;
  transition:
    background-color 280ms var(--ease-editorial),
    border-color 280ms var(--ease-editorial),
    backdrop-filter 280ms var(--ease-editorial);
  pointer-events: auto;
}

.ed-nav.solid {
  background: rgba(8, 10, 15, 0.88);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border-bottom-color: var(--hairline-subtle);
}

.ed-nav-inner {
  max-width: var(--grid-max);
  height: var(--nav-height);
  margin: 0 auto;
  padding: 0 var(--gutter-x);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
}

.ed-brand {
  display: inline-flex;
  align-items: center;
  gap: 11px;
  background: transparent;
  border: none;
  padding: 6px 0;
  cursor: pointer;
  color: var(--ink-primary);
  min-width: 0;
}

.brand-star {
  font-size: 11px;
  line-height: 1;
  color: var(--ink-accent);
  flex-shrink: 0;
  transition: transform 0.45s cubic-bezier(0.22, 1, 0.36, 1), color var(--dur-hover) var(--ease-editorial);
}

.ed-brand:hover .brand-star {
  transform: rotate(45deg) scale(1.15);
  color: #f3ede2;
}

.brand-wordmark {
  font-family: 'Syne', var(--font-display);
  font-size: 13.5px;
  font-weight: 500;
  letter-spacing: 0.08em;
  color: var(--ink-primary);
  white-space: nowrap;
}

.brand-wordmark em {
  font-family: 'Instrument Serif', Georgia, serif;
  font-style: italic;
  font-size: 16.5px;
  font-weight: 400;
  letter-spacing: 0.03em;
  color: #dfc496;
}

.brand-cosmic-id {
  padding-left: 12px;
  margin-left: 2px;
  border-left: 1px solid var(--hairline);
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.14em;
  color: var(--ink-muted);
  white-space: nowrap;
}

.ed-links {
  display: inline-flex;
  align-items: center;
  gap: 28px;
}

.ed-nav-link {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 0;
  background: transparent;
  border: none;
  font-family: var(--font-mono);
  font-size: 10.5px;
  font-weight: 400;
  letter-spacing: 0.16em;
  color: var(--ink-secondary);
  cursor: pointer;
  white-space: nowrap;
  transition: color var(--dur-hover) var(--ease-editorial);
}

.ed-nav-link::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: 2px;
  height: 1px;
  background: var(--ink-accent);
  transform: scaleX(0);
  transform-origin: left;
  transition: transform 240ms var(--ease-editorial);
}

.ed-nav-link:hover {
  color: var(--ink-primary);
}

.ed-nav-link.active {
  color: var(--ink-primary);
}

.ed-nav-link.active::after {
  transform: scaleX(1);
}

.ed-nav-link.accent {
  color: var(--ink-accent);
}

.ed-nav-link.accent:hover {
  color: var(--ink-primary);
}

.nav-count {
  font-family: var(--font-mono);
  font-size: 9px;
  color: var(--ink-accent);
  font-variant-numeric: tabular-nums;
}

.nav-divider {
  width: 1px;
  height: 14px;
  background: var(--hairline);
}

.mobile-only {
  display: none;
}

.mobile-actions {
  align-items: center;
  gap: 14px;
}

.mobile-quick-link {
  background: transparent;
  border: none;
  font-family: var(--font-body);
  font-size: 12px;
  letter-spacing: 0.08em;
  color: var(--ink-accent);
  padding: 8px 4px;
  cursor: pointer;
}

.mobile-menu-btn {
  width: 38px;
  height: 38px;
  display: inline-flex;
  flex-direction: column;
  align-items: flex-end;
  justify-content: center;
  gap: 6px;
  background: transparent;
  border: none;
  cursor: pointer;
  padding: 6px 2px;
}

.menu-line {
  display: block;
  height: 1px;
  background: var(--ink-primary);
  transition: transform 240ms var(--ease-editorial), width 240ms var(--ease-editorial);
}

.menu-line:first-child {
  width: 22px;
}

.menu-line:last-child {
  width: 15px;
}

.menu-line.open:first-child {
  width: 20px;
  transform: translateY(3.5px) rotate(45deg);
}

.menu-line.open:last-child {
  width: 20px;
  transform: translateY(-3.5px) rotate(-45deg);
}

.mobile-drawer {
  flex-direction: column;
  padding: 8px var(--gutter-x) 20px;
  background: rgba(8, 10, 15, 0.96);
  border-top: 1px solid var(--hairline-subtle);
  border-bottom: 1px solid var(--hairline);
}

.mobile-nav-item {
  display: grid;
  grid-template-columns: 28px 1fr auto;
  align-items: baseline;
  gap: 12px;
  padding: 15px 0;
  background: transparent;
  border: none;
  border-bottom: 1px solid var(--hairline-subtle);
  text-align: left;
  cursor: pointer;
  color: var(--ink-secondary);
}

.mobile-nav-item:last-child {
  border-bottom: none;
}

.mobile-nav-item.active {
  color: var(--ink-primary);
}

.mobile-nav-item.active .m-num {
  color: var(--ink-accent);
}

.m-num {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  color: var(--ink-muted);
}

.m-label {
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.14em;
}

.m-zh {
  font-family: var(--font-body);
  font-size: 12px;
  color: var(--ink-muted);
}

.ed-menu-fade-enter-active,
.ed-menu-fade-leave-active {
  transition: opacity 220ms var(--ease-editorial), transform 220ms var(--ease-editorial);
}

.ed-menu-fade-enter-from,
.ed-menu-fade-leave-to {
  opacity: 0;
  transform: translateY(-8px);
}

@media (max-width: 900px) {
  .desktop-only {
    display: none !important;
  }

  .mobile-only {
    display: flex;
  }

  .brand-wordmark {
    font-size: 11.5px;
    letter-spacing: 0.18em;
  }
}
</style>
