import DefaultTheme from 'vitepress/theme'
import { h } from 'vue'
import '@fontsource-variable/hahmlet'
import Home from './Home.vue'
import PostList from './PostList.vue'
import PostMeta from './PostMeta.vue'
import NextPosts from './NextPosts.vue'
import './style.css'
export default {
  extends: DefaultTheme,
  Layout: () => h(DefaultTheme.Layout, null, { 'doc-before': () => h(PostMeta), 'doc-after': () => h(NextPosts) }),
  enhanceApp({ app }) {
    app.component('Home', Home)
    app.component('PostList', PostList)
  }
}
