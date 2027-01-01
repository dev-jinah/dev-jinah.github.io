import DefaultTheme from 'vitepress/theme'
import { h } from 'vue'
import Home from './Home.vue'
import PostList from './PostList.vue'
import PostMeta from './PostMeta.vue'
import './style.css'
export default {
  extends: DefaultTheme,
  Layout: () => h(DefaultTheme.Layout, null, { 'doc-before': () => h(PostMeta) }),
  enhanceApp({ app }) {
    app.component('Home', Home)
    app.component('PostList', PostList)
  }
}
