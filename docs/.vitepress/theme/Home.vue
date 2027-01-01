<script setup>
import { computed } from 'vue'
import { useData, withBase } from 'vitepress'
import Patchwork from './Patchwork.vue'
import { data } from './posts.data.mjs'
import { nameOf } from './categories.mjs'

// 첫 화면에 먼저 보여 줄 글. 첫 번째 글은 크게 나온다
const picks = ['connection-pool-size', 'imports-safe-to-repeat', 'readable-codes', 'jobs-that-block-the-scheduler', 'mariadb-deadlock-in-batch', 'postmessage-event-filtering', 'one-blocking-line']

const { lang } = useData()
const en = computed(() => lang.value.startsWith('en'))
const base = computed(() => (en.value ? '/en' : ''))
const chosen = computed(() => picks.map((s) => data.find((p) => p.url === `${base.value}/posts/${s}`)).filter(Boolean))
const t = computed(() => en.value
  ? { h: 'Jinah Han, full-stack engineer', p: 'I build and run batch, messaging and settlement systems with Java and Vue.js, from the screen to the database. Here I take ten years of scattered notes, mend them one piece at a time, and sew them together.', read: 'Read the posts', about: 'About me', first: 'Start here', all: 'See all posts' }
  : { h: '풀스택 개발자 한진아입니다', p: 'Java와 Vue.js로 배치, 메시지 발송, 정산 시스템을 화면부터 DB까지 만들고 운영해 왔습니다. 10년 동안 여러 곳에 흩어 둔 기록을 한 조각씩 고쳐 여기에 잇습니다.', read: '글 읽기', about: '소개', first: '먼저 읽어 볼 글', all: '글 전체 보기' })
</script>

<template>
  <div class="home">
    <header class="wrap intro">
      <h1>{{ t.h }}</h1>
      <div>
        <p>{{ t.p }}</p>
        <a class="go" :href="withBase(base + '/posts/')">{{ t.read }}</a>
        <a class="sub" :href="withBase(base + '/about')">{{ t.about }}</a>
      </div>
    </header>
    <Patchwork />
    <section class="wrap first">
      <h2>{{ t.first }}</h2>
      <div class="picks">
        <a v-for="(p, i) in chosen" :key="p.url" :href="withBase(p.url)" :class="['pick', 'c-' + p.category, { lead: !i }]">
          <span class="topic">{{ nameOf(p.category, en) }}</span>
          <strong>{{ p.title }}</strong>
          <span class="desc">{{ p.description }}</span>
        </a>
      </div>
      <p class="all"><a :href="withBase(base + '/posts/')">{{ t.all }}</a></p>
    </section>
  </div>
</template>
