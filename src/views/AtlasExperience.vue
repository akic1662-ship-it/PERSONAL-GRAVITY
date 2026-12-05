<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
} from "vue";
import { DEFAULT_MOTION_CONFIG, getTestMotionCssVars } from "../engine/motion/motionConfig";
import type { SimulationTelemetry } from "../types/universe";
import UniverseCanvas from "../components/universe/UniverseCanvas.vue";
import PairResult from "../components/profile/PairResult.vue";
import { GRAVITIES, PULLS, rank } from "../data/psychology/model";
import {
  QUESTION_BANK_V4,
  ACTS,
  type AtlasOptionId,
} from "../data/questionnaire/questionBankV4";
import {
  buildAtlas,
  type V4PortraitResult,
  type AtlasModule,
} from "../engines/atlas/portraitEngine";
import {
  cleanOldBrowserData,
  choose,
  freshSession,
  loadSession,
  saveSession,
} from "../engines/atlas/session";
import { atlasVisualProfile } from "../engines/atlas/visual";
import { atlasPairSnapshot } from "../engines/atlas/synastry";
import { COSMIC_CONCEPTS } from "../data/cosmos/cosmicConcepts";
import { COSMIC_SIGNATURE_COPY_V4 } from "../data/cosmicSignatureCopyV4";
import { renderPersonalGravityPoster } from "../engine/rendering/shareCardRenderer";
import type { UniverseSimulation } from "../engine/UniverseSimulation";
import { BODY_FOR_PULL } from '../data/assetSlots'
import {
  createOwnedInvitation,
  loadOwnedInvitation,
  pairingLink,
  fetchInvitation,
  fetchParticipants,
  closeInvitations,
  revokeOwnedInvitation,
  removeConnection,
  submitPairing,
  participantToken,
  withdrawOwnConnection,
  fetchOwnConnection,
  type OwnedInvitation,
} from "../engine/profile/pairingClient";
import {
  compatiblePair,
  type Invitation,
  type Connection,
} from "../engine/profile/pairing";
import { personalTracks } from "../data/personalLyricLibrary";
import { displayTrackText } from "../engine/profile/lyricSelectionV4";

const session = ref(freshSession());
const view = ref<"home" | "test" | "result" | "connections">("home");
const report = shallowRef<V4PortraitResult | null>(null);
const sim = shallowRef<UniverseSimulation | null>(null);
const reducedMotion = window.matchMedia(
  "(prefers-reduced-motion: reduce)",
).matches;
const motionStyle = getTestMotionCssVars(DEFAULT_MOTION_CONFIG, reducedMotion);
const pulse = ref<{ id: AtlasOptionId; x: number; y: number; targetX: number; targetY: number; serial: number } | null>(null);
const pointerOrigin = ref<{ id: AtlasOptionId; x: number; y: number; targetX: number; targetY: number } | null>(null);
const exiting = ref(false), synthesizing = ref(false), homeExiting = ref(false);
const revealProgress = ref(1), revealing = ref(false), revealStage = ref("");
let disposed = false;
const timers = new Map<ReturnType<typeof setTimeout>, () => void>();
function delay(ms: number) {
  if (disposed || ms <= 0) return Promise.resolve();
  return new Promise<void>(resolve => {
    const timer = setTimeout(() => { timers.delete(timer); resolve(); }, ms);
    timers.set(timer, resolve);
  });
}
function rememberOrigin(event: PointerEvent, id: AtlasOptionId) {
  if (locked.value) return;
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
  const target = (event.currentTarget as HTMLElement).querySelector("input")!.getBoundingClientRect();
  pointerOrigin.value = { id, x: event.clientX - box.left, y: event.clientY - box.top,
    targetX: target.left + target.width / 2 - box.left, targetY: target.top + target.height / 2 - box.top };
  // Press feedback must also play when the selected answer stays the same.
  selectionFeedback(id);
}
function selectionFeedback(id: AtlasOptionId) {
  if (locked.value || reducedMotion) return;
  const point = pointerOrigin.value?.id === id ? pointerOrigin.value : { x: 30, y: 30, targetX: 30, targetY: 30 };
  pulse.value = { id, x: point.x, y: point.y, targetX: point.targetX, targetY: point.targetY, serial: (pulse.value?.serial ?? 0) + 1 };
}
function telemetry(next: SimulationTelemetry) {
  revealing.value = next.reveal.isActive;
  revealProgress.value = next.reveal.uiRevealProgress;
  revealStage.value = next.reveal.stage;
}
const revealLabels: Record<string, string> = {
  THE_VOID: "深空正在展开", FIRST_LIGHT: "第一束星光正在显现",
  GRAVITY: "引力中心正在汇聚", ORBIT: "运行轨道正在形成",
  REVELATION: "你的宇宙正在抵达",
};
const selected = ref<AtlasOptionId | null>(null),
  locked = ref(false),
  message = ref(""),
  busy = ref(false);
const nickname = ref(""),
  consent = ref(false),
  incoming = shallowRef<Invitation | null>(null),
  owned = shallowRef<OwnedInvitation | null>(null);
const records = ref<Connection[]>([]),
  connection = shallowRef<Connection | null>(null),
  withdrawn = ref(false);
const activeModule = ref("coreGravity"),
  playing = ref(true),
  posterUrl = ref(""),
  posterBlob = shallowRef<Blob | null>(null);
const title = ref<HTMLElement | null>(null);
const posterDialog = ref<HTMLDialogElement | null>(null);
const question = computed(
  () => QUESTION_BANK_V4.questions[session.value.current]!,
);
const act = computed(() => ACTS[question.value.act - 1]!);
const signature = computed(() =>
  report.value ? COSMIC_SIGNATURE_COPY_V4[report.value.cosmicSignature] : null,
);
const songIndex = ref(0);
const song = computed(() =>
  report.value
    ? personalTracks(report.value.cosmicSignature)[songIndex.value]
    : null,
);
const inviteId = new URLSearchParams(location.search).get("invite");
const chapters = computed(() =>
  report.value
    ? [...report.value.portraitModules, ...report.value.specialDiscoveries]
    : [],
);
const profiles = computed(() =>
  report.value
    ? [
        { name: "渴望", profile: report.value.desireScores },
        { name: "敏感点", profile: report.value.sensitivityScores },
        { name: "保护方式", profile: report.value.protectionScores },
        { name: "现实行动", profile: report.value.actionScores },
      ]
    : [],
);
const selfProfiles = computed(() =>
  report.value
    ? [
        { name: "现实中的自己", profile: report.value.actualSelfProfile },
        { name: "希望成为的自己", profile: report.value.idealSelfProfile },
        { name: "认为应该成为的自己", profile: report.value.oughtSelfProfile },
      ]
    : [],
);
function ready(value: UniverseSimulation) {
  sim.value = value;
  if (report.value)
    value.applyPortraitV4(atlasVisualProfile(report.value), "quick");
  if (reducedMotion) {
    value.togglePlay();
    playing.value = false;
  }
}
function setRoute(next: typeof view.value) {
  view.value = next;
  const url = new URL(location.href);
  url.searchParams.set("atlas", next);
  history.replaceState(null, "", url);
}
async function begin() {
  if (locked.value) return;
  selected.value = session.value.answers[question.value.questionId] ?? null;
  if (view.value === "home" && !reducedMotion) {
    locked.value = true;
    homeExiting.value = true;
    await delay(DEFAULT_MOTION_CONFIG.transitionDuration / 2);
    if (disposed) return;
    homeExiting.value = false;
    locked.value = false;
  }
  setRoute("test");
  await nextTick();
  title.value?.focus();
}
async function back() {
  if (locked.value || session.value.current === 0) return;
  locked.value = true;
  exiting.value = !reducedMotion;
  try {
    await delay(reducedMotion ? 0 : DEFAULT_MOTION_CONFIG.transitionDuration / 2);
    if (disposed) return;
    session.value.current--;
    selected.value = session.value.answers[question.value.questionId] ?? null;
    pulse.value = null;
    saveSession(session.value);
    exiting.value = false;
    await nextTick();
    title.value?.focus();
    await delay(reducedMotion ? 0 : DEFAULT_MOTION_CONFIG.questionEnterDuration);
  } finally {
    if (!disposed) { locked.value = false; exiting.value = false; }
  }
}
async function confirm() {
  if (!selected.value || locked.value || synthesizing.value) return;
  locked.value = true;
  const id = question.value.questionId;
  const option = selected.value;
  try {
    choose(session.value, id, option);
    exiting.value = !reducedMotion;
    await delay(reducedMotion ? 0 : DEFAULT_MOTION_CONFIG.transitionDuration / 2);
    if (disposed) return;
    if (session.value.current === QUESTION_BANK_V4.questions.length - 1) {
      // Validate all answers before starting the completion ceremony.
      buildAtlas(session.value.answers);
      session.value.completed = true;
      saveSession(session.value);
      synthesizing.value = !reducedMotion;
      exiting.value = false;
      await delay(reducedMotion ? 0 : DEFAULT_MOTION_CONFIG.synthesisDuration);
      if (disposed) return;
      synthesizing.value = false;
      showReport(reducedMotion ? "none" : "full");
    } else {
      session.value.current++;
      saveSession(session.value);
      selected.value = session.value.answers[question.value.questionId] ?? null;
      pulse.value = null;
      exiting.value = false;
      await nextTick();
      title.value?.focus();
      await delay(reducedMotion ? 0 : DEFAULT_MOTION_CONFIG.questionEnterDuration);
    }
  } catch (error) {
    message.value = error instanceof Error ? error.message : String(error);
  } finally {
    if (!disposed) { locked.value = false; exiting.value = false; }
  }
}
function showReport(reveal: "full" | "quick" | "none" = "quick") {
  try {
    const r = buildAtlas(session.value.answers);
    report.value = r;
    const saved = localStorage.getItem("pg_atlas21_song_" + r.cosmicId);
    const pool = personalTracks(r.cosmicSignature);
    songIndex.value = Math.max(
      0,
      pool.findIndex((t) => t.lyricId === (saved ?? r.selectedLyricId)),
    );
    owned.value = loadOwnedInvitation(r.cosmicId);
    revealProgress.value = reveal === "full" ? 0 : 1;
    sim.value?.applyPortraitV4(atlasVisualProfile(r), reveal);
    setRoute("result");
  } catch (error) {
    message.value = String(error);
    begin();
  }
}
function retake() {
  session.value = freshSession();
  saveSession(session.value);
  report.value = null;
  connection.value = null;
  begin();
}
function changeSong() {
  if (!report.value) return;
  const pool = personalTracks(report.value.cosmicSignature);
  songIndex.value = (songIndex.value + 1) % pool.length;
  localStorage.setItem(
    "pg_atlas21_song_" + report.value.cosmicId,
    pool[songIndex.value]!.lyricId,
  );
}
function observe(chapter: AtlasModule) {
  activeModule.value = chapter.moduleId;
  const gravity = chapter.evidence.supportingSignals[0]?.gravityId;
  if (gravity) sim.value?.selectBody(BODY_FOR_PULL[gravity]);
  if (report.value) {
    const pulls = [
      ...new Set(
        chapter.evidence.supportingSignals.map((signal) => signal.gravityId),
      ),
    ];
    sim.value?.setNarrative({
      concept: chapter.moduleId,
      primaryId: BODY_FOR_PULL[pulls[0] ?? report.value.primaryPull],
      secondaryId: BODY_FOR_PULL[pulls[1] ?? report.value.secondaryPull],
      seed: report.value.universeSeed,
    });
  }
  // Narrative chapters use the existing field, trail, focus and camera controls.
  const mapping = COSMIC_CONCEPTS[chapter.moduleId]?.animationMapping;
  sim.value?.updateLayers({
    showField: ["field", "lensing"].includes(mapping ?? ""),
    showTrails: true,
    showLabels: true,
  });
}
async function task(action: () => Promise<void>) {
  if (busy.value) return;
  busy.value = true;
  message.value = "";
  try {
    await action();
  } catch (error) {
    message.value = error instanceof Error ? error.message : String(error);
  } finally {
    busy.value = false;
  }
}
async function makePoster() {
  await task(async () => {
    if (!report.value) return;
    const canvas = await renderPersonalGravityPoster({
      kind: "atlas",
      result: report.value,
    });
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("图片生成失败"))),
        "image/png",
      ),
    );
    if (posterUrl.value) URL.revokeObjectURL(posterUrl.value);
    posterBlob.value = blob;
    posterUrl.value = URL.createObjectURL(blob);
    await nextTick();
    posterDialog.value?.showModal();
  });
}
function closePoster() {
  posterDialog.value?.close();
  if (posterUrl.value) URL.revokeObjectURL(posterUrl.value);
  posterUrl.value = "";
}
function download() {
  if (!posterUrl.value) return;
  const link = document.createElement("a");
  link.href = posterUrl.value;
  link.download = (report.value?.cosmicId ?? "personal-gravity") + ".png";
  link.click();
}
async function sharePoster() {
  if (!posterBlob.value) return;
  const file = new File(
    [posterBlob.value],
    (report.value?.cosmicId ?? "atlas") + ".png",
    { type: "image/png" },
  );
  if (navigator.canShare?.({ files: [file] }))
    await navigator.share({ files: [file], title: "PERSONAL GRAVITY" });
  else download();
}
async function openConnections() {
  setRoute("connections");
  await refresh();
}
async function refresh() {
  await task(async () => {
    if (owned.value) records.value = await fetchParticipants(owned.value);
  });
}
async function invite() {
  await task(async () => {
    if (!report.value || !nickname.value.trim())
      throw new Error("请填写展示昵称。");
    owned.value = await createOwnedInvitation(
      report.value.cosmicId,
      nickname.value,
      atlasPairSnapshot(report.value),
    );
    message.value = "邀请已创建。同一链接可以邀请多位参与者。";
  });
}
async function pair() {
  await task(async () => {
    if (!report.value || !incoming.value || !consent.value)
      throw new Error("请先阅读授权范围并主动勾选。");
    if (!nickname.value.trim()) throw new Error("请填写展示昵称。");
    connection.value = await submitPairing(
      incoming.value,
      nickname.value,
      atlasPairSnapshot(report.value),
    );
    withdrawn.value = false;
  });
}
async function withdraw() {
  await task(async () => {
    if (!incoming.value) return;
    const token = participantToken(incoming.value.invitationId);
    if (token) await withdrawOwnConnection(incoming.value.invitationId, token);
    connection.value = null;
    withdrawn.value = true;
    consent.value = false;
    message.value = "配对授权已撤销，云端对应昵称、画像及关系结果已移除。";
  });
}
async function remove(record: Connection) {
  await task(async () => {
    if (owned.value) {
      await removeConnection(owned.value, record.relationshipId);
      records.value = await fetchParticipants(owned.value);
      if (connection.value?.relationshipId === record.relationshipId)
        connection.value = null;
    }
  });
}
async function revokeOwner() {
  await task(async () => {
    if (owned.value) {
      await revokeOwnedInvitation(owned.value);
      if (report.value)
        localStorage.removeItem(
          "pg_atlas21_pairing_owner_" + report.value.cosmicId,
        );
      owned.value = null;
      records.value = [];
      connection.value = null;
      message.value = "邀请授权已撤销，云端邀请画像与关系结果已删除。";
    }
  });
}
async function closeInvite() {
  await task(async () => {
    if (owned.value) {
      await closeInvitations(owned.value);
      owned.value.invitation.accepting = false;
      message.value = "邀请已关闭，新参与者不能再提交。";
    }
  });
}
function keydown(event: KeyboardEvent) {
  if (
    view.value !== "test" ||
    (event.target instanceof HTMLElement &&
      event.target.closest("input,textarea,button"))
  )
    return;
  const idx = ["1", "2", "3", "4"].indexOf(event.key);
  if (idx >= 0 && question.value.options[idx] && !locked.value) {
    selected.value = question.value.options[idx]!.optionId;
    selectionFeedback(selected.value);
  }
  if (event.key === "Enter") {
    event.preventDefault();
    void confirm();
  }
}
let refreshTimer: ReturnType<typeof setInterval> | undefined;
onMounted(async () => {
  try {
    await cleanOldBrowserData();
  } catch {
    message.value = "浏览器限制了本地保存，刷新后可能需要重新作答。";
  }
  session.value = loadSession();
  if (inviteId)
    await task(async () => {
      const invite = await fetchInvitation(inviteId);
      if (!compatiblePair(invite.snapshot, invite.snapshot))
        throw new Error("旧邀请已失效，请使用 Atlas V4 的新邀请。");
      incoming.value = invite;
      const token = participantToken(inviteId);
      if (token)
        connection.value = (
          await fetchOwnConnection(inviteId, token)
        ).connection;
    });
  if (session.value.completed) showReport();
  else if (new URLSearchParams(location.search).get("atlas") === "test")
    begin();
  window.addEventListener("keydown", keydown);
  refreshTimer = setInterval(() => {
    if (view.value === "connections" && owned.value && !busy.value)
      void refresh();
  }, 15000);
});
onBeforeUnmount(() => {
  disposed = true;
  for (const [timer, resolve] of timers) { clearTimeout(timer); resolve(); }
  timers.clear();
  window.removeEventListener("keydown", keydown);
  clearInterval(refreshTimer);
  if (posterUrl.value) URL.revokeObjectURL(posterUrl.value);
});
</script>

<template>
  <main
    class="atlas"
    :class="{ reporting: view === 'result', testing: view === 'test', 'reduced-motion': reducedMotion }"
    :style="motionStyle"
  >
    <div class="atlas-universe"><UniverseCanvas @ready="ready" @telemetry="telemetry" /></div>
    <div class="atlas-shade" aria-hidden="true" />
    <header class="atlas-nav">
      <button :disabled="locked" class="atlas-brand" @click="setRoute('home')">
        PERSONAL GRAVITY
      </button>
      <nav aria-label="主导航" :inert="locked">
        <button @click="begin">探索</button>
        <button v-if="report" @click="setRoute('result')">我的星图</button>
        <button v-if="report" @click="openConnections">双人引力</button>
      </nav>
    </header>
    <p v-if="message" class="atlas-status" role="status">{{ message }}</p>
    <section v-if="view === 'home'" class="atlas-home atlas-enter" :class="{ 'home-exiting': homeExiting }">
      <p class="atlas-kicker">AN ATLAS OF YOUR INNER UNIVERSE.</p>
      <h1>你有自己的<br />引力中心。</h1>
      <p>
        某些看不见的力量，改变着你的轨迹。<br />从熟悉的生活场景，辨认自己的内在宇宙。
      </p>
      <p v-if="incoming">{{ incoming.nickname }} 邀请你一起探索双人引力。</p>
      <button
        class="atlas-primary"
        @click="session.completed ? showReport() : begin()"
      >
        {{
          session.completed
            ? "打开我的星图"
            : Object.keys(session.answers).length
              ? "继续探索"
              : "开始探索"
        }}
        →
      </button>
      <p class="atlas-meta">21 道单选 · 三段探索 · 约 5–7 分钟</p>
      <p class="atlas-disclaimer">
        基于心理学理论构思的原创自我探索，尚未经过心理测量学验证。
      </p>
    </section>
    <section v-if="view === 'test' && !synthesizing" class="atlas-test" :class="{ 'is-exiting': exiting }" :aria-busy="locked">
      <div class="atlas-kicker">ACT {{ question.act }} · {{ act.title }}</div>
      <p>
        {{ act.chinese }}
        <span class="atlas-meta"
          >{{ String(session.current + 1).padStart(2, "0") }} / 21</span
        >
      </p>
      <progress :value="session.current + 1" max="21" aria-label="探索进度" />
      <div class="atlas-orbital-progress" aria-hidden="true">
        <span v-for="n in 21" :key="n" :class="{ complete: n <= session.current, current: n === session.current + 1 }" />
        <i :style="{ left: `${session.current / 20 * 100}%` }" />
      </div>
      <h1 :key="question.questionId + 'title'" ref="title" class="atlas-question-enter" tabindex="-1">{{ question.title }}</h1>
      <p :key="question.questionId + 'scenario'" class="atlas-scenario atlas-question-enter">{{ question.scenario }}</p>
      <p v-if="session.current === 0" class="atlas-meta">
        {{ QUESTION_BANK_V4.instructions }}
      </p>
      <fieldset :key="question.questionId" :disabled="locked">
        <legend class="sr-only">选择最接近的一项</legend>
        <label
          v-for="(option, index) in question.options"
          :key="option.optionId"
          class="atlas-option"
          :class="{ chosen: selected === option.optionId }"
          :style="{ '--option-delay': `${index * DEFAULT_MOTION_CONFIG.optionStagger}ms` }"
          @pointerdown="rememberOrigin($event, option.optionId)"
        >
          <input
            v-model="selected"
            type="radio"
            name="answer"
            :value="option.optionId"
            @change="selectionFeedback(option.optionId)"
            @keydown.space="selectionFeedback(option.optionId)"
          />
          <span v-if="pulse?.id === option.optionId" :key="pulse.serial" class="atlas-option-wave" aria-hidden="true" :style="{ left: pulse.x + 'px', top: pulse.y + 'px' }" />
          <span v-if="pulse?.id === option.optionId" :key="'motes-' + pulse.serial" class="atlas-option-motes" aria-hidden="true" :style="{ left: pulse.targetX + 'px', top: pulse.targetY + 'px' }">
            <i v-for="n in 12" :key="n" :style="{ '--mote-angle': ((n - 1) * 30) + 'deg', '--mote-delay': (n * 6) + 'ms' }" />
          </span>
          <span class="atlas-letter">{{ index + 1 }}</span><span>{{
            option.optionText
          }}</span>
        </label>
      </fieldset>
      <footer class="atlas-test-actions">
        <button :disabled="session.current === 0 || locked" @click="back">
          上一题
        </button>
        <button
          class="atlas-primary"
          :disabled="!selected || locked"
          @click="confirm"
        >
          {{ session.current === 20 ? "生成我的星图" : "确认选择 →" }}
        </button>
      </footer>
      <button class="atlas-text" @click="setRoute('home')">
        保存进度，稍后继续
      </button>
    </section>
    <section v-if="synthesizing" class="atlas-synthesis" role="status" aria-live="polite">
    <div class="atlas-synthesis-field" aria-hidden="true">
      <span v-for="n in 21" :key="n" class="atlas-signal" :style="{ '--signal-angle': `${(n - 1) * 360 / 21}deg`, '--signal-delay': `${(n % 3) * 35}ms` }" />
      <span class="atlas-synthesis-core" />
      <span v-for="n in 3" :key="'ring'+n" class="atlas-synthesis-ring" :style="{ '--ring-size': `${70+n*60}px` }" />
    </div>
    <p class="atlas-kicker">YOUR SIGNALS ARE CONVERGING</p>
    <h1>21 个选择，正在汇聚成你的星图。</h1>
  </section>
  <div v-if="view === 'result' && revealing && revealProgress < 0.8" class="atlas-reveal-status" role="status">
    <p>{{ revealLabels[revealStage] ?? "你的个人宇宙正在显现" }}</p>
  </div>
  <template v-if="view === 'result' && report">
      <section class="atlas-cosmos" :style="{ opacity: revealProgress }">
        <p class="atlas-kicker">{{ signature?.[0] }}</p>
        <h1>{{ signature?.[1] }}</h1>
        <p>{{ report.personalStatement }}</p>
        <div class="atlas-controls">
          <button
            @click="
              playing = !playing;
              sim?.togglePlay();
            "
          >
            {{ playing ? "暂停宇宙" : "继续运行" }}
          </button>
          <button @click="sim?.zoomIn()">放大</button
          ><button @click="sim?.zoomOut()">缩小</button
          ><button @click="sim?.resetView()">复位</button>
        </div>
        <p class="atlas-meta">{{ report.cosmicId }} · 可平移与缩放</p>
      </section>
      <aside class="atlas-report" :class="{ 'report-ready': revealProgress >= 0.5 }" :style="{ opacity: revealProgress }" :inert="revealProgress < 0.5" aria-label="INNER COSMIC REPORT">
        <div class="atlas-kicker">INNER COSMIC REPORT</div>
        <article
          v-for="chapter in chapters"
          :key="chapter.copyId"
          class="atlas-chapter"
          :class="{ active: activeModule === chapter.moduleId }"
        >
          <button class="atlas-chapter-title" @click="observe(chapter)">
            <span class="atlas-kicker">{{
              COSMIC_CONCEPTS[chapter.moduleId]?.englishName
            }}</span>
            <h2>{{ chapter.title }}</h2>
          </button>
          <p>{{ chapter.body }}</p>
          <div
            v-if="chapter.moduleId === 'gravityProfile'"
            class="atlas-profile"
          >
            <details v-for="layer in profiles" :key="layer.name">
              <summary>{{ layer.name }} · 查看独立分布</summary>
              <div v-for="pull in PULLS" :key="pull" class="atlas-bar">
                <button @click="sim?.selectBody(BODY_FOR_PULL[pull])">
                  {{ GRAVITIES[pull].nameZh }}
                </button>
                <meter
                  :value="layer.profile.normalized[pull]"
                  max="100"
                  :aria-label="GRAVITIES[pull].nameZh"
                />
                <span>{{ layer.profile.normalized[pull].toFixed(1) }}%</span>
              </div>
            </details>
          </div>
          <div v-if="chapter.moduleId === 'gravityDistortion'">
            <div
              v-for="self in selfProfiles"
              :key="self.name"
              class="atlas-self"
            >
              <strong>{{ self.name }}</strong>
              <p>
                {{
                  self.profile.activeWeight
                    ? GRAVITIES[rank(self.profile.normalized)[0]!].nameZh
                    : "尚无适用行动记录"
                }}
              </p>
              <span class="atlas-meta"
                >{{
                  self.profile.activeWeight
                    ? self.profile.evidence[rank(self.profile.normalized)[0]!]
                        .evidenceCount
                    : 0
                }}
                道题支持</span
              >
            </div>
          </div>
          <details v-if="chapter.evidence.evidenceCount" class="atlas-evidence">
            <summary>
              观测依据 · {{ chapter.evidence.evidenceCount }} 题
            </summary>
            <p v-for="qid in chapter.evidence.supportingQuestionIds" :key="qid">
              <strong>{{
                QUESTION_BANK_V4.questions.find((q) => q.questionId === qid)
                  ?.title
              }}</strong><br />
              {{
                QUESTION_BANK_V4.questions
                  .find((q) => q.questionId === qid)
                  ?.options.find((o) => o.optionId === report?.answers[qid])
                  ?.optionText
              }}
            </p>
          </details>
        </article>
        <section v-if="song" class="atlas-chapter">
          <span class="atlas-kicker">THEME SOUNDTRACK</span>
          <h2>{{ song.songTitle }}</h2>
          <p>{{ song.artist }}</p>
          <blockquote>{{ displayTrackText(song) }}</blockquote>
          <button @click="changeSong">更换主题曲 ↻</button>
        </section>
        <div class="atlas-actions">
          <button class="atlas-primary" :disabled="busy" @click="makePoster">
            生成高清海报</button
          ><button @click="openConnections">邀请一个人 →</button>
        </div>
        <button class="atlas-text" @click="retake">重新探索</button>
        <p class="atlas-disclaimer">
          相对分布用于本次自我探索。结果属于规则生成的个人观察，不能用于临床诊断。
        </p>
      </aside>
    </template>
    <section v-if="view === 'connections' && report" class="atlas-connections">
      <p class="atlas-kicker">MY COSMIC CONNECTIONS</p>
      <h1>让两个宇宙相遇。</h1>
      <label class="atlas-field"
        >展示昵称<input
          v-model="nickname"
          maxlength="24"
          autocomplete="nickname"
      /></label>
      <template v-if="incoming">
        <h2>{{ incoming.nickname }} 的邀请</h2>
        <p>
          同意后，邀请者可以查看你的昵称、脱敏引力分布及关系结果。原始答案保存在本机。你可随时撤销配对授权。
        </p>
        <label class="atlas-consent"
          ><input
            v-model="consent"
            type="checkbox"
          />我同意使用脱敏画像配对，并允许邀请者查看关系结果。</label
        >
        <button
          class="atlas-primary"
          :disabled="busy || !consent || !incoming.accepting"
          @click="pair"
        >
          同意并生成双人宇宙
        </button>
        <button v-if="connection && !withdrawn" @click="withdraw">
          撤销我的配对授权
        </button>
      </template>
      <button
        v-if="!owned"
        class="atlas-primary"
        :disabled="busy"
        @click="invite"
      >
        创建我的专属邀请
      </button>
      <template v-if="owned">
        <p>邀请链接可供多人参与，各自形成独立记录。</p>
        <label class="atlas-field"
          >公开邀请链接<input
            readonly
            :value="pairingLink(owned.invitation.invitationId)"
            @focus="($event.target as HTMLInputElement).select()"
        /></label>
        <button :disabled="busy" @click="closeInvite">
          {{ owned.invitation.accepting ? "停止接受新参与者" : "邀请已关闭" }}
        </button>
        <button :disabled="busy" @click="refresh">刷新记录</button>
        <button :disabled="busy" @click="revokeOwner">
          撤销我的邀请授权并删除全部关系
        </button>
        <h2>{{ records.length }} 个共同轨道</h2>
        <article
          v-for="row in records"
          :key="row.relationshipId"
          class="atlas-record"
        >
          <button @click="connection = row">
            {{ row.nickname }} · {{ row.relationship.type }} ·
            {{ row.relationship.index }} / 100<br /><small>{{
              new Date(row.completedAt).toLocaleString()
            }}</small>
          </button>
          <button :disabled="busy" @click="remove(row)">撤销并删除</button>
        </article>
      </template>
      <PairResult
        v-if="connection && (incoming || owned)"
        :key="connection.relationshipId"
        :invitation="incoming ?? owned!.invitation"
        :connection="connection"
      />
    </section>
    <dialog
      v-if="posterUrl"
      ref="posterDialog"
      class="atlas-modal"
      aria-label="高清画像海报"
      @cancel.prevent="closePoster"
    >
      <button autofocus @click="closePoster()">关闭预览</button>
      <img :src="posterUrl" alt="个人宇宙画像海报" width="1080" height="1920" />
      <div>
        <button class="atlas-primary" @click="download">保存 PNG</button
        ><button @click="sharePoster">分享海报</button>
      </div>
    </dialog>
  </main>
</template>
<style scoped>
.atlas {
  height: 100dvh;
  overflow-y: auto;
  overflow-x: clip;
  position: relative;
  color: #e4e5e8;
  --atlas-gold: #e5b98a;
  font-family: "Noto Sans SC", sans-serif;
}
.atlas-shade {
  position: fixed;
  inset: 0;
  background: linear-gradient(90deg, rgba(6, 7, 10, 0.86), rgba(6, 7, 10, 0.1));
  pointer-events: none;
}
.atlas-nav {
  position: relative;
  z-index: 3;
  padding: 22px 4vw;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 14px;
  border-bottom: 1px solid #ffffff15;
}
.atlas-brand {
  font-family: "Space Grotesk", sans-serif;
  letter-spacing: 0.12em;
}
.atlas-nav nav {
  display: flex;
  gap: 12px;
}
button {
  font: inherit;
  color: inherit;
  cursor: pointer;
  background: transparent;
  border: 1px solid #ffffff25;
  border-radius: 2px;
  padding: 12px 18px;
  min-height: 44px;
}
button:hover {
  background: #ffffff0c;
}
button:disabled {
  opacity: 0.4;
  cursor: default;
}
button:focus-visible,
input:focus-visible,
summary:focus-visible {
  outline: 2px solid #e5b98a;
  outline-offset: 4px;
}
.atlas-primary {
  background: #e5b98a;
  color: #111319;
  border-color: #e5b98a;
}
.atlas-primary:hover {
  background: #f5cc9f;
}
.atlas-home,
.atlas-test,
.atlas-connections {
  position: relative;
  z-index: 1;
  margin: 7vh 7vw;
  max-width: 660px;
}
h1,
h2,
p {
  margin: 0 0 22px;
}
h1 {
  font-weight: 400;
  font-size: clamp(36px, 5.5vw, 76px);
  line-height: 1.3;
  letter-spacing: 0.02em;
}
h2 {
  font-size: 24px;
  font-weight: 400;
  line-height: 1.5;
}
p {
  line-height: 1.95;
  color: #c1c4cc;
}
.atlas-kicker,
.atlas-meta {
  font-family: "IBM Plex Mono", monospace;
  letter-spacing: 0.06em;
  font-size: 12px;
  color: #aeb4c0;
}
.atlas-kicker {
  color: #e5b98a;
}
.atlas-disclaimer {
  font-size: 12px;
  max-width: 540px;
  margin-top: 28px;
  color: #9a9fa8;
}
.atlas-home .atlas-meta {
  margin-top: 18px;
}
.atlas-status {
  position: relative;
  z-index: 5;
  padding: 14px 5vw;
  background: #342d25;
}
.atlas-test {
  max-width: 760px;
  margin: 4vh auto;
  background: #080b10ef;
  padding: 32px;
  box-sizing: border-box;
}
.atlas-test h1 {
  font-size: 32px;
  margin-top: 26px;
}
.atlas-scenario {
  font-size: 18px;
}
.atlas-test progress {
  width: 100%;
  height: 3px;
  accent-color: #e5b98a;
}
fieldset {
  border: 0;
  padding: 0;
  margin: 26px 0;
}
.atlas-option {
  display: flex;
  align-items: center;
  gap: 16px;
  border: 1px solid #ffffff24;
  padding: 18px;
  margin: 12px 0;
  cursor: pointer;
  line-height: 1.7;
  min-height: 64px;
  box-sizing: border-box;
}
.atlas-option.chosen {
  border-color: #e5b98a;
  background: #e5b98a10;
}
.atlas-option input {
  accent-color: #e5b98a;
}
.atlas-letter {
  font-family: "IBM Plex Mono";
  color: #b8a18b;
}
.atlas-test-actions {
  display: flex;
  justify-content: space-between;
  gap: 20px;
}
.atlas-text {
  border: 0;
  margin-top: 16px;
  padding-left: 0;
  font-size: 13px;
}
.atlas-cosmos {
  position: fixed;
  top: 145px;
  left: 5vw;
  width: 49vw;
  pointer-events: none;
}
.atlas-cosmos h1 {
  font-size: 45px;
}
.atlas-cosmos p {
  max-width: 470px;
}
.atlas-controls {
  pointer-events: auto;
  display: flex;
  gap: 8px;
  margin-top: 34vh;
}
.atlas-controls button {
  font-size: 12px;
  padding: 10px;
}
.atlas-report {
  position: relative;
  margin: 30px 3vw 80px 61vw;
  width: 36vw;
  padding: 28px;
  background: #090c12eb;
  box-sizing: border-box;
}
.atlas-chapter {
  padding: 32px 0;
  border-bottom: 1px solid #ffffff20;
}
.atlas-chapter-title {
  text-align: left;
  border: 0;
  padding: 0;
  width: 100%;
}
.atlas-chapter-title h2 {
  margin-top: 14px;
}
.atlas-chapter.active {
  border-bottom-color: #e5b98a;
}
.atlas-chapter blockquote {
  margin: 0 0 24px;
  line-height: 1.8;
}
.atlas-evidence {
  font-size: 13px;
  color: #aab2c1;
}
.atlas-evidence p {
  margin-top: 16px;
}
.atlas-profile details {
  padding: 16px 0;
}
.atlas-profile summary {
  cursor: pointer;
}
.atlas-bar {
  display: grid;
  grid-template-columns: 90px 1fr 52px;
  gap: 8px;
  align-items: center;
  font-size: 12px;
  margin: 12px 0;
}
.atlas-bar button {
  padding: 8px 0;
  border: 0;
}
.atlas-bar meter {
  width: 100%;
  accent-color: #e5b98a;
}
.atlas-self {
  padding: 14px 0;
  border-top: 1px solid #ffffff18;
}
.atlas-self p {
  margin: 6px 0;
}
.atlas-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 26px;
}
.atlas-field {
  display: block;
  margin: 24px 0;
  color: #bfc6d0;
}
.atlas-field input {
  display: block;
  width: 100%;
  box-sizing: border-box;
  color: #e4e5e8;
  background: #111722;
  border: 1px solid #ffffff40;
  padding: 15px;
  font: inherit;
  margin-top: 10px;
  min-height: 48px;
}
.atlas-consent {
  display: block;
  line-height: 1.9;
  margin-bottom: 24px;
}
.atlas-consent input {
  margin-right: 12px;
}
.atlas-connections {
  max-width: 1000px;
  margin: auto;
  padding: 50px 5vw;
  background: #080b10ee;
}
.atlas-record {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 18px 0;
  border-bottom: 1px solid #ffffff25;
}
.atlas-modal {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100dvh;
  max-width: none;
  max-height: none;
  box-sizing: border-box;
  margin: 0;
  border: 0;
  color: #e4e5e8;
  z-index: 30;
  background: #07090cf5;
  overflow: auto;
  display: flex;
  align-items: center;
  flex-direction: column;
  gap: 14px;
  padding: 20px;
}
.atlas-modal img {
  width: min(400px, 85vw);
  height: auto;
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
@media (max-width: 760px) {
  .atlas-nav {
    padding: 16px;
    flex-wrap: wrap;
  }
  .atlas-brand {
    font-size: 13px;
    padding-left: 0;
  }
  .atlas-nav nav {
    gap: 6px;
  }
  .atlas-nav nav button {
    font-size: 12px;
    padding: 8px;
  }
  .atlas-home {
    margin: 10vh 7vw;
  }
  .atlas-test {
    margin: 16px 12px;
    padding: 20px;
  }
  .atlas-test h1 {
    font-size: 28px;
  }
  .atlas-option {
    padding: 14px 10px;
    gap: 8px;
    font-size: 15px;
  }
  .atlas-test-actions {
    position: sticky;
    bottom: 0;
    background: #080b10;
    padding: 12px 0 max(12px, env(safe-area-inset-bottom));
  }
  .atlas-cosmos {
    position: relative;
    top: auto;
    left: auto;
    width: auto;
    padding: 32px 6vw;
    min-height: 420px;
    box-sizing: border-box;
  }
  .atlas-cosmos h1 {
    font-size: 34px;
  }
  .atlas-controls {
    margin-top: 180px;
    gap: 6px;
  }
  .atlas-cosmos .atlas-meta {
    font-size: 10px;
    margin-top: 12px;
  }
  .atlas-report {
    margin: 0;
    width: 100%;
    padding: 24px 6vw;
    background: #090c12f5;
  }
  .atlas-connections {
    padding: 28px 6vw;
    overflow-wrap: anywhere;
  }
  .atlas-connections h1 {
    font-size: 34px;
  }
  .atlas-record {
    flex-wrap: wrap;
  }
  .atlas-nav button {
    white-space: nowrap;
  }
  .atlas-modal {
    padding-bottom: env(safe-area-inset-bottom);
  }
}
@media (prefers-reduced-motion: reduce) {
  * {
    scroll-behavior: auto !important;
    transition: none !important;
  }
}
</style>

<style scoped>
.atlas-universe { position:fixed; inset:0; transform:translateZ(0); }
.reporting .atlas-universe { top:320px; right:auto; width:59vw; height:calc(100dvh - 320px); }
.reporting .atlas-shade { background:linear-gradient(180deg,#06070a77,transparent 50%); }
.atlas-cosmos { z-index:1; }
@media(max-width:760px) {
 .reporting .atlas-universe { position:absolute; top:340px; left:0; width:100%; height:280px; }
 .atlas-cosmos { min-height:600px; }
 .atlas-controls { margin-top:310px; }
}
</style>

<style scoped>
.atlas-controls button {
  border-radius:999px;
  background:rgba(12,10,22,.42);
  border-color:rgba(255,255,255,.06);
  backdrop-filter:blur(14px);
}
.atlas-controls button:hover {border-color:rgba(255,255,255,.14)}
</style>

<style scoped>
.atlas-enter { animation: atlas-content-in var(--motion-question-enter,350ms) ease-out both; }
.atlas-option {
 position:relative; overflow:hidden; isolation:isolate;
 transition:border-color var(--motion-selection,340ms) ease,background-color var(--motion-selection,340ms) ease,box-shadow var(--motion-selection,340ms) ease;
 animation:atlas-content-in var(--motion-question-enter,350ms) ease-out var(--option-delay,0ms) both;
}
.atlas-option > :not(.atlas-option-wave):not(.atlas-option-motes) {position:relative;z-index:1}
.atlas-option.chosen {box-shadow:inset 3px 0 0 #e5b98a,0 0 24px #e5b98a12}
.atlas-option-wave {position:absolute;width:26px;height:26px;border-radius:50%;border:.25px solid #f8d9ae99;box-sizing:border-box;background:radial-gradient(circle,#ffe8c766,#e5b98a33 45%,transparent 72%);z-index:0;pointer-events:none;animation:atlas-option-wave var(--motion-selection,340ms) ease-out forwards}
.atlas-question-enter {animation:atlas-content-in var(--motion-question-enter,350ms) ease-out both}
.atlas-scenario.atlas-question-enter {animation-delay:45ms}
.atlas-test.is-exiting fieldset,.atlas-test.is-exiting .atlas-scenario,.atlas-test.is-exiting h1 {opacity:0;transition:opacity 200ms ease}
.atlas-test progress::-webkit-progress-value {transition:width var(--motion-progress,400ms) ease}
.atlas-cosmos,.atlas-report {transition:opacity 180ms ease}
.atlas-synthesis {position:relative;z-index:5;min-height:calc(100dvh - 110px);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;text-align:center}
.atlas-synthesis h1 {font-size:clamp(22px,3vw,36px);max-width:600px}
.atlas-synthesis-field {position:relative;width:min(70vw,360px);height:min(70vw,360px);margin-bottom:20px}
.atlas-signal {position:absolute;top:50%;left:50%;width:4px;height:4px;border-radius:50%;background:#e4e5e8;box-shadow:0 0 12px #e5b98a;animation:atlas-signal-converge var(--motion-synthesis,1700ms) ease-in-out var(--signal-delay,0ms) both}
.atlas-synthesis-ring {position:absolute;top:50%;left:50%;width:var(--ring-size);height:var(--ring-size);border:1px solid #e5b98a40;border-radius:50%;transform:translate(-50%,-50%);animation:atlas-ring-reveal var(--motion-synthesis,1700ms) ease both}
.atlas-synthesis-core {position:absolute;top:50%;left:50%;width:90px;height:90px;background:radial-gradient(circle,#fff9,#e5b98a33 35%,transparent 70%);transform:translate(-50%,-50%);animation:atlas-core-reveal var(--motion-synthesis,1700ms) ease both}
.atlas-reveal-status {position:fixed;z-index:10;inset:40% 12% auto;text-align:center;pointer-events:none}
@keyframes atlas-content-in {from{opacity:0}to{opacity:1}}
@keyframes atlas-option-wave {from{transform:translate(-50%,-50%) scale(.3);opacity:.9}to{transform:translate(-50%,-50%) scale(24);opacity:0}}
@keyframes atlas-signal-converge {from{transform:rotate(var(--signal-angle)) translateX(150px);opacity:.2}60%{opacity:1}to{transform:rotate(calc(var(--signal-angle) + 65deg)) translateX(0);opacity:.4}}
@keyframes atlas-ring-reveal {from{opacity:0;clip-path:inset(50%)}to{opacity:1;clip-path:inset(0)}}
@keyframes atlas-core-reveal {from{opacity:0;scale:.4}to{opacity:1;scale:1.3}}
@media(prefers-reduced-motion:reduce){
 .atlas-enter,.atlas-option,.atlas-question-enter {animation:none}
 .atlas-option-wave {display:none}
 .atlas-cosmos,.atlas-report,.atlas-option {transition:none}
}
</style>

<style scoped>
.atlas-enter {animation-duration:var(--motion-intro,1100ms)}
.atlas-orbital-progress {position:relative;display:flex;justify-content:space-between;align-items:center;height:18px;margin:10px 3px 0}
.atlas-orbital-progress::before {content:"";position:absolute;left:0;right:0;top:8px;height:1px;background:#ffffff20}
.atlas-orbital-progress span {position:relative;width:5px;height:5px;border-radius:50%;background:#40434d;transition:background-color var(--motion-progress,400ms)}
.atlas-orbital-progress span.complete {background:#a68b6d}
.atlas-orbital-progress span.current {background:#e5b98a;box-shadow:0 0 12px #e5b98a77}
.atlas-orbital-progress i {position:absolute;top:6px;width:7px;height:7px;border-radius:50%;background:#fff0dd;box-shadow:0 0 12px #e5b98a;transform:translateX(-50%);transition:left var(--motion-progress,400ms) ease}
.atlas-report.report-ready .atlas-chapter {animation:atlas-content-in var(--motion-question-enter,350ms) ease-out both}
@media(prefers-reduced-motion:reduce) {
 .atlas-orbital-progress i,.atlas-orbital-progress span {transition:none}
 .atlas-report.report-ready .atlas-chapter {animation:none}
}
</style>

<style scoped>
.atlas-home.home-exiting {animation:none;opacity:0;transition:opacity 200ms ease}
.atlas-test.is-exiting .atlas-question-enter {animation:none}
.atlas button {transition:background-color 160ms ease,border-color 160ms ease,color 160ms ease,box-shadow 160ms ease}
.atlas button:active:not(:disabled) {box-shadow:inset 0 0 0 1px #e5b98a66}
@media(prefers-reduced-motion:reduce) {.atlas button,.atlas-home.home-exiting{transition:none}}
</style>

<style scoped>
.atlas-option-motes {position:absolute;z-index:2;pointer-events:none}
.atlas-option-motes i {position:absolute;width:2px;height:2px;border-radius:50%;background:#f1d7b4;box-shadow:0 0 5px #e5b98a99;animation:atlas-mote-converge var(--motion-selection,340ms) ease-out var(--mote-delay,0ms) both}
@keyframes atlas-mote-converge {
 from {transform:rotate(var(--mote-angle)) translateX(54px);opacity:0}
 20% {opacity:.95}
 to {transform:rotate(calc(var(--mote-angle) + 35deg)) translateX(0);opacity:0}
}
@media(prefers-reduced-motion:reduce) {.atlas-option-motes {display:none}}
</style>
