import { createContentLoader } from 'vitepress'
export default createContentLoader(['posts/*.md', 'en/posts/*.md'], {
  transform: (raw) => raw
    .filter((p) => !p.url.endsWith('/posts/') && !p.frontmatter.unlisted)
    .map((p) => ({
      url: p.url, en: p.url.startsWith('/en/'), title: p.frontmatter.title, description: p.frontmatter.description,
      category: p.frontmatter.category, featured: !!p.frontmatter.featured, half: p.frontmatter.period === 'half',
      date: new Date(p.frontmatter.date).toISOString().slice(0, 10),
      updated: p.frontmatter.updated ? new Date(p.frontmatter.updated).toISOString().slice(0, 10) : ''
    }))
    .sort((a, b) => (b.updated || b.date).localeCompare(a.updated || a.date) || b.date.localeCompare(a.date))
})
