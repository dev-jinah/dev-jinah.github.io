<script setup>
import { computed, ref } from 'vue'
import { useData, withBase } from 'vitepress'
import { data } from './posts.data.mjs'
import { patchwork } from './patchwork.mjs'
import { categories, nameOf } from './categories.mjs'
import { when } from './when.mjs'

const { lang } = useData()
const en = computed(() => lang.value.startsWith('en'))
const posts = computed(() => data.filter((p) => p.en === en.value))
const wide = computed(() => patchwork(posts.value, 1440, 400))
const tall = computed(() => patchwork(posts.value, 340, 980, true))
const pieces = computed(() => {
  const small = new Map(tall.value.pieces.map((p) => [p.url, p]))
  const info = new Map(posts.value.map((p) => [p.url, p]))
  return wide.value.pieces.map((p, i) => {
    const s = small.get(p.url)
    return {
      ...info.get(p.url), shade: i % 3,
      style: { '--x': p.x, '--y': p.y, '--w': p.w, '--h': p.h, '--sx': s.x, '--sy': s.y, '--sw': s.w, '--sh': s.h }
    }
  })
})
const topics = computed(() => categories
  .map(([id]) => ({ id, name: nameOf(id, en.value), count: posts.value.filter((p) => p.category === id).length }))
  .filter((t) => t.count))

const topic = ref('')
const now = ref(null)
const stop = ref(0) // 탭 키로는 한 번만 멈추고, 안에서는 화살표로 옮긴다
const links = ref([])
const move = (e, i) => {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
  if (!step) return
  e.preventDefault()
  stop.value = (i + step + pieces.value.length) % pieces.value.length
  links.value[stop.value].focus()
}
const t = computed(() => en.value
  ? { label: 'Every post, by year', hint: 'Each piece is one post. Choose one to read it.', topics: 'Show one topic', all: 'All' }
  : { label: '해마다 남긴 글', hint: '조각 하나가 글 한 편입니다. 골라서 읽어 보세요.', topics: '주제 하나만 보기', all: '전체' })
</script>

<template>
  <section class="patch" :aria-label="t.label">
    <div class="cloth" @mouseleave="now = null">
      <a
        v-for="(p, i) in pieces" :key="p.url" :ref="(el) => (links[i] = el)"
        :href="withBase(p.url)" :style="p.style" :class="['piece', 'c-' + p.category, 's' + p.shade, { off: topic && topic !== p.category }]"
        :tabindex="i === stop ? 0 : -1" :aria-label="p.title"
        @mouseenter="now = p" @focus="now = p; stop = i" @keydown="move($event, i)"
      />
    </div>
    <ol class="years wide"><li v-for="s in wide.strips" :key="s.year" :style="{ width: s.len + '%' }"><b>{{ s.year }}</b></li></ol>
    <ol class="years tall" aria-hidden="true"><li v-for="s in tall.strips" :key="s.year" :style="{ height: s.len + '%' }"><b>{{ s.year }}</b></li></ol>
    <div class="wrap under">
      <p class="now" :class="now && 'c-' + now.category">
        <template v-if="now"><strong>{{ now.title }}</strong><span>{{ nameOf(now.category, en) }}, {{ when(now.date, now.half, en) }}</span></template>
        <template v-else>{{ t.hint }}</template>
      </p>
      <div class="topics" role="group" :aria-label="t.topics">
        <button class="any" :aria-pressed="!topic" @click="topic = ''">{{ t.all }} <span>{{ posts.length }}</span></button>
        <button v-for="x in topics" :key="x.id" :class="'c-' + x.id" :aria-pressed="topic === x.id" @click="topic = topic === x.id ? '' : x.id"><i />{{ x.name }} <span>{{ x.count }}</span></button>
      </div>
    </div>
  </section>
</template>
