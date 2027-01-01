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
  <header v-if="f.category" :class="['post-head', 'c-' + f.category]">
    <p class="topic">{{ nameOf(f.category, en) }}</p>
    <h1>{{ f.title }}</h1>
    <p v-if="f.description" class="lead">{{ f.description }}</p>
    <dl>
      <div><dt>{{ en ? 'First written' : '처음 쓴 때' }}</dt><dd>{{ when(d(f.date), f.period === 'half', en) }}</dd></div>
      <div v-if="f.updated"><dt>{{ en ? 'Revised' : '고쳐 쓴 날' }}</dt><dd>{{ d(f.updated) }}</dd></div>
      <div v-if="(f.origin || []).length > 1"><dt>{{ en ? 'Original notes (Korean)' : '처음 쓴 글' }}</dt><dd><a v-for="(o, i) in f.origin" :key="o" :href="o" target="_blank" rel="noreferrer" :aria-label="(en ? 'Original note ' : '처음 쓴 글 ') + (i + 1)">{{ i + 1 }}</a></dd></div>
      <div v-else-if="f.origin"><dt>{{ en ? 'Original' : '원문' }}</dt><dd><a :href="f.origin[0]" target="_blank" rel="noreferrer">{{ f.origin[0].includes('medium.com') ? 'Medium' : (en ? 'Korean post' : '처음 쓴 글') }}</a></dd></div>
    </dl>
  </header>
</template>
