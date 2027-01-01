<script setup>
import { computed } from 'vue'
import { useData } from 'vitepress'
import { nameOf } from './categories.mjs'
import { when } from './when.mjs'
const { frontmatter: f, lang } = useData()
const en = computed(() => lang.value.startsWith('en'))
const d = (x) => (x ? new Date(x).toISOString().slice(0, 10) : '')
</script>
<template>
  <header v-if="f.category" class="post-head vp-doc">
    <p class="cat">{{ nameOf(f.category, en) }}</p>
    <h1>{{ f.title }}</h1>
    <p class="when">{{ when(d(f.date), f.period === 'half', en) }}<template v-if="f.updated">, {{ en ? 'updated' : '보강' }} {{ d(f.updated) }}</template>
      <template v-if="(f.origin || []).length > 1"> · {{ en ? `From ${f.origin.length} original notes (Korean)` : `처음 쓴 글 ${f.origin.length}편` }}:<template v-for="(o, i) in f.origin" :key="o">{{ ' ' }}<a :href="o" target="_blank" rel="noreferrer" :aria-label="(en ? 'Original note ' : '처음 쓴 글 ') + (i + 1)">{{ i + 1 }}</a></template></template>
      <template v-else-if="f.origin"> · <a :href="f.origin[0]" target="_blank" rel="noreferrer">{{ f.origin[0].includes('medium.com') ? (en ? 'Also on Medium' : 'Medium 영어 원문') : (en ? 'Original post (Korean)' : '처음 쓴 글') }}</a></template>
    </p>
  </header>
</template>
