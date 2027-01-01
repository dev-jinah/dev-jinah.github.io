<script setup>
import { computed } from 'vue'
import { useData, useRoute, withBase } from 'vitepress'
import { data } from './posts.data.mjs'
import { nameOf } from './categories.mjs'
import { when } from './when.mjs'
const { frontmatter: f, lang } = useData()
const route = useRoute()
const en = computed(() => lang.value.startsWith('en'))
// 같은 주제에서 이 글 다음 차례의 세 편
const next = computed(() => {
  const l = data.filter((p) => p.en === en.value && p.category === f.value.category)
  const at = l.findIndex((p) => withBase(p.url) === route.path.replace(/\.html$/, ''))
  return [1, 2, 3].map((n) => l[(at + n) % l.length]).filter((p, i, a) => p && a.indexOf(p) === i && l.indexOf(p) !== at)
})
</script>
<template>
  <nav v-if="f.category && next.length" class="next" :aria-label="en ? 'More on this topic' : '같은 주제의 글'">
    <h2>{{ en ? `More on ${nameOf(f.category, en)}` : `${nameOf(f.category, en)} 글 더 읽기` }}</h2>
    <div>
      <a v-for="(p, i) in next" :key="p.url" :href="withBase(p.url)" :class="['c-' + p.category, 's' + i]"><strong>{{ p.title }}</strong><span>{{ when(p.date, p.half, en) }}</span></a>
    </div>
  </nav>
</template>
