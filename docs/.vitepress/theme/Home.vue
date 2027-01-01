<script setup>
import { computed } from 'vue'
import { useData, withBase } from 'vitepress'
import PostList from './PostList.vue'
const { lang } = useData()
const en = computed(() => lang.value.startsWith('en'))
const t = computed(() => en.value
  ? { h: 'Jinah Han, backend-focused full-stack engineer', p: 'I build and run Java services: batch jobs, messaging, settlement and the databases under them, plus Vue.js front ends when a project needs one. This blog is where I rewrite ten years of notes with what I know now.', cta: 'Read the posts', about: 'About me', chart: 'Notes I wrote, by year', recent: 'Selected posts', all: 'See all posts', y16: 'security and networking', y22: 'Java and servers', y23: 'AWS and locking', y26: 'production incidents' }
  : { h: 'Java 백엔드 개발자 한진아입니다', p: 'Java로 배치, 메시지 발송, 정산 시스템을 만들고 운영해 왔고, 화면이 필요하면 Vue.js로 직접 만듭니다. 10년 동안 적어 둔 기록을 지금 아는 내용으로 다시 씁니다.', cta: '글 읽기', about: '소개', chart: '해마다 남긴 기록', recent: '먼저 읽어 볼 글', all: '글 전체 보기', y16: '보안과 네트워크', y22: 'Java와 서버', y23: 'AWS와 Lock', y26: '운영 장애 해결' })
const years = computed(() => [[2016, 81, t.value.y16], [2022, 17, t.value.y22], [2023, 43, t.value.y23], [2026, 40, t.value.y26]])
const base = computed(() => (en.value ? '/en' : ''))
</script>
<template>
  <div class="home">
    <section class="hero">
      <div class="wrap">
        <div>
          <h1>{{ t.h }}</h1>
          <p>{{ t.p }}</p>
          <a class="go" :href="withBase(base + '/posts/')">{{ t.cta }}</a>
          <a class="sub" :href="withBase(base + '/about')">{{ t.about }}</a>
        </div>
        <figure>
          <figcaption>{{ t.chart }}</figcaption>
          <div v-for="y in years" :key="y[0]" class="bar">
            <b>{{ y[0] }}</b>
            <span><i :style="{ width: (y[1] / 81) * 100 + '%' }">{{ y[1] }}</i><em>{{ y[2] }}</em></span>
          </div>
        </figure>
      </div>
    </section>
    <section class="wrap recent">
      <h2>{{ t.recent }}</h2>
      <PostList :limit="8" />
      <p class="all"><a :href="withBase(base + '/posts/')">{{ t.all }}</a></p>
    </section>
  </div>
</template>
