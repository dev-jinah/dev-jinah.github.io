<script setup>
import { computed } from 'vue'
import { useData } from 'vitepress'
import { nameOf } from './categories.mjs'
const { frontmatter: f, lang } = useData()
const en = computed(() => lang.value.startsWith('en'))
const d = (x) => (x ? new Date(x).toISOString().slice(0, 10) : '')
</script>
<template>
  <header v-if="f.category" class="post-head vp-doc">
    <p class="cat">{{ nameOf(f.category, en) }}</p>
    <h1>{{ f.title }}</h1>
    <p class="when">{{ d(f.date) }}<template v-if="f.updated">, {{ en ? 'updated' : '보강' }} {{ d(f.updated) }}</template>
      <template v-for="(o, i) in f.origin" :key="o"> · <a :href="o" target="_blank" rel="noreferrer">{{ en ? (o.includes('medium.com') ? 'Also on Medium' : 'Original note (Korean)') : (o.includes('medium.com') ? 'Medium 영어 원문' : '처음 쓴 글') }}{{ f.origin.length > 1 ? ' ' + (i + 1) : '' }}</a></template>
    </p>
  </header>
</template>
