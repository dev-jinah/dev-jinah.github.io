<script setup>
import { computed } from 'vue'
import { useData, withBase } from 'vitepress'
import PostList from './PostList.vue'
import { data } from './posts.data.mjs'
const { lang } = useData()
const en = computed(() => lang.value.startsWith('en'))
const t = computed(() => en.value
  ? { h: 'Jinah Han, full-stack engineer', p: 'I build and run batch, messaging and settlement systems with Java and Vue.js, from the screen to the database. This blog is where I rewrite ten years of notes with what I know now.', cta: 'Read the posts', about: 'About me', chart: 'Notes I wrote, by year', recent: 'Selected posts', all: 'See all posts', y16: 'security and networking', y17: 'SQL Server and networks', y18: 'SQL and C++', y19: 'procedures and C#', y20: 'first Vue screens', y21: 'Spring Boot and Docker', y22: 'Java and servers', y23: 'AWS, locking and databases', y24: 'operations and API design', y25: 'batch jobs and troubleshooting', y26: 'production incidents' }
  : { h: '풀스택 개발자 한진아입니다', p: 'Java와 Vue.js로 배치, 메시지 발송, 정산 시스템을 화면부터 DB까지 만들고 운영해 왔습니다. 10년 동안 적어 둔 기록을 지금 아는 내용으로 다시 씁니다.', cta: '글 읽기', about: '소개', chart: '해마다 남긴 기록', recent: '먼저 읽어 볼 글', all: '글 전체 보기', y16: '보안과 네트워크', y17: 'SQL Server와 네트워크', y18: 'SQL과 C++', y19: '프로시저와 C#', y20: 'Vue로 만든 화면', y21: 'Spring Boot와 Docker', y22: 'Java와 서버', y23: 'AWS, Lock, DB', y24: '운영과 API 설계', y25: '배치와 문제 해결', y26: '운영 장애 해결' })
// 예전 블로그에서 옮긴 기록 수. 업무 노트에서 정리한 글(period: half)은 글 목록에서 세어 더한다
const moved = { 2016: 81, 2017: 0, 2018: 0, 2019: 0, 2020: 0, 2021: 0, 2022: 17, 2023: 43, 2024: 0, 2025: 0, 2026: 40 }
const added = (year) => data.filter((p) => !p.en && p.half && p.date.startsWith(String(year))).length
const years = computed(() => Object.keys(moved).map((y) => [y, moved[y] + added(y), t.value['y' + y.slice(2)]]))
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
