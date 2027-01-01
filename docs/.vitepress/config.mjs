import { defineConfig } from 'vitepress'

const site = 'https://dev-jinah.github.io'
const nav = (en) => [
  { text: en ? 'Posts' : '글', link: (en ? '/en' : '') + '/posts/' },
  { text: en ? 'About' : '소개', link: (en ? '/en' : '') + '/about' }
]

export default defineConfig({
  title: 'Jinah Han',
  cleanUrls: true,
  head: [['link', { rel: 'stylesheet', href: 'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css' }], ['link', { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' }], ['meta', { name: 'theme-color', content: '#24407c' }]],
  sitemap: { hostname: site },
  markdown: { theme: { light: 'github-light', dark: 'github-dark' } },
  transformHead({ pageData }) {
    const path = pageData.relativePath.replace(/(^|\/)index\.md$/, '$1').replace(/\.md$/, '')
    const ko = path.replace(/^en(\/|$)/, '')
    const f = pageData.frontmatter
    const one = f.koOnly || f.enOnly || f.unlisted // 한 언어로만 있는 글
    return [
      ['link', { rel: 'canonical', href: pageData.frontmatter.canonical || `${site}/${path}` }],
      ...(one ? [] : [
        ['link', { rel: 'alternate', hreflang: 'ko', href: `${site}/${ko}` }],
        ['link', { rel: 'alternate', hreflang: 'en', href: `${site}/en/${ko}` }]
      ]),
      ['meta', { property: 'og:title', content: pageData.title }],
      ['meta', { property: 'og:description', content: pageData.description }]
    ]
  },
  locales: {
    root: {
      label: '한국어', lang: 'ko-KR',
      description: '풀스택 개발자 한진아의 기술 블로그',
      themeConfig: {
        nav: nav(false),
        outline: { label: '이 글의 목차', level: [2, 3] },
        docFooter: { prev: false, next: false },
        darkModeSwitchLabel: '화면 모드', sidebarMenuLabel: '메뉴', returnToTopLabel: '맨 위로', langMenuLabel: '언어 바꾸기'
      }
    },
    en: {
      label: 'English', lang: 'en-US',
      description: 'Engineering notes by Jinah Han, full-stack engineer',
      themeConfig: { nav: nav(true), outline: { label: 'On this page', level: [2, 3] }, docFooter: { prev: false, next: false } }
    }
  },
  themeConfig: {
    socialLinks: [{ icon: 'github', link: 'https://github.com/dev-jinah' }, { icon: { svg: '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" fill="currentColor"><circle cx="7" cy="12" r="6.2"/><ellipse cx="17" cy="12" rx="3" ry="5.9"/><ellipse cx="22.3" cy="12" rx="1.2" ry="5.3"/></svg>' }, link: 'https://medium.com/@dev-jinah', ariaLabel: 'Medium' }],
    search: {
      provider: 'local',
      options: { locales: { root: { translations: { button: { buttonText: '검색', buttonAriaLabel: '검색' }, modal: { noResultsText: '검색 결과가 없어요', resetButtonTitle: '지우기', footer: { selectText: '선택', navigateText: '이동', closeText: '닫기' } } } } } }
    }
  }
})
