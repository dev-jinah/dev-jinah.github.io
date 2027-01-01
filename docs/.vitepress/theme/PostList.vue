<script setup>
import { computed, ref } from 'vue'
import { useData, withBase } from 'vitepress'
import { data } from './posts.data.mjs'
import { categories, nameOf } from './categories.mjs'
import { when } from './when.mjs'
const { lang } = useData()
const en = computed(() => lang.value.startsWith('en'))
const all = computed(() => data.filter((p) => p.en === en.value))
const topics = computed(() => categories.map(([id]) => ({ id, name: nameOf(id, en.value), count: all.value.filter((p) => p.category === id).length })).filter((t) => t.count))
const pick = ref('')
const years = computed(() => {
  const l = all.value.filter((p) => !pick.value || p.category === pick.value).sort((a, b) => b.date.localeCompare(a.date))
  return [...new Set(l.map((p) => p.date.slice(0, 4)))].map((y) => ({ y, list: l.filter((p) => p.date.startsWith(y)) }))
})
</script>
<template>
  <div class="topics" role="group" :aria-label="en ? 'Filter by topic' : '주제로 거르기'">
    <button class="any" :aria-pressed="!pick" @click="pick = ''">{{ en ? 'All' : '전체' }} <span>{{ all.length }}</span></button>
    <button v-for="x in topics" :key="x.id" :class="'c-' + x.id" :aria-pressed="pick === x.id" @click="pick = pick === x.id ? '' : x.id"><i />{{ x.name }} <span>{{ x.count }}</span></button>
  </div>
  <section v-for="g in years" :key="g.y" class="year">
    <h2 :id="'y' + g.y">{{ g.y }}</h2>
    <ul>
      <li v-for="p in g.list" :key="p.url">
        <a :href="withBase(p.url)" :class="'c-' + p.category">
          <strong>{{ p.title }}</strong>
          <span class="desc">{{ p.description }}</span>
          <span class="when">{{ nameOf(p.category, en) }}, {{ when(p.date, p.half, en) }}</span>
        </a>
      </li>
    </ul>
  </section>
</template>
