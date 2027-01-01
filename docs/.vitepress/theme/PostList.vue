<script setup>
import { computed, ref } from 'vue'
import { useData, withBase } from 'vitepress'
import { data } from './posts.data.mjs'
import { categories, nameOf } from './categories.mjs'
import { when } from './when.mjs'
const props = defineProps({ filter: Boolean, limit: Number })
const { lang } = useData()
const en = computed(() => lang.value.startsWith('en'))
const all = computed(() => data.filter((p) => p.en === en.value))
const used = computed(() => categories.filter((c) => all.value.some((p) => p.category === c[0])))
const pick = ref('')
const list = computed(() => {
  const l = all.value.filter((p) => !pick.value || p.category === pick.value)
  return props.limit ? [...l].sort((a, b) => b.featured - a.featured).slice(0, props.limit) : l
})
</script>
<template>
  <div v-if="props.filter" class="chips" role="group" :aria-label="en ? 'Filter by topic' : '주제로 거르기'">
    <button :aria-pressed="!pick" @click="pick = ''">{{ en ? 'All' : '전체' }}</button>
    <button v-for="c in used" :key="c[0]" :aria-pressed="pick === c[0]" @click="pick = c[0]">{{ nameOf(c[0], en) }}</button>
  </div>
  <ul class="posts">
    <li v-for="p in list" :key="p.url">
      <a :href="withBase(p.url)">
        <span class="cat">{{ nameOf(p.category, en) }}</span>
        <strong>{{ p.title }}</strong>
        <span class="desc">{{ p.description }}</span>
        <span class="when">{{ when(p.date, p.half, en) }}<template v-if="p.updated">, {{ en ? 'updated' : '보강' }} {{ p.updated }}</template></span>
      </a>
    </li>
  </ul>
</template>
