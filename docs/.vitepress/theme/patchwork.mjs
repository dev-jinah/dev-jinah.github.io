// 글 한 편을 천 조각 하나로 보고 직사각형 안에 빈틈없이 잇는다 (squarified treemap)
const squarify = (items, x, y, w, h) => {
  const total = items.reduce((s, i) => s + i.v, 0)
  const scale = (w * h) / total
  const out = []
  let rest = items.map((i) => ({ ...i, a: i.v * scale }))
  const worst = (row, side) => {
    const s = row.reduce((t, r) => t + r.a, 0)
    return Math.max(...row.map((r) => Math.max((side * side * r.a) / (s * s), (s * s) / (side * side * r.a))))
  }
  while (rest.length) {
    const side = Math.min(w, h)
    const row = [rest[0]]
    let n = 1
    while (n < rest.length && worst([...row, rest[n]], side) <= worst(row, side)) row.push(rest[n++])
    const thick = row.reduce((t, r) => t + r.a, 0) / side
    let at = 0
    for (const r of row) {
      const len = r.a / thick
      out.push(w >= h ? { ...r, x, y: y + at, w: thick, h: len } : { ...r, x: x + at, y, w: len, h: thick })
      at += len
    }
    if (w >= h) { x += thick; w -= thick } else { y += thick; h -= thick }
    rest = rest.slice(n)
  }
  return out
}

// 연도마다 띠를 하나씩 만들고 그 안을 채운다. 띠의 너비는 글의 수를 따르되 너무 좁아지지 않게 한다
export const patchwork = (posts, width, height, tall = false) => {
  const years = [...new Set(posts.map((p) => p.date.slice(0, 4)))].sort()
  const weight = years.map((y) => Math.max(posts.filter((p) => p.date.startsWith(y)).length, 5))
  const sum = weight.reduce((a, b) => a + b, 0)
  const mean = posts.reduce((s, p) => s + p.size, 0) / posts.length
  const long = tall ? height : width
  let at = 0
  const strips = []
  const pieces = []
  years.forEach((year, i) => {
    const len = (weight[i] / sum) * long
    const own = posts.filter((p) => p.date.startsWith(year))
      .map((p) => ({ p, v: Math.min(Math.max(p.size / mean, 0.6), 1.9) }))
      .sort((a, b) => b.v - a.v)
    const box = tall ? [0, at, width, len] : [at, 0, len, height]
    for (const r of squarify(own, ...box)) {
      pieces.push({ url: r.p.url, x: (r.x / width) * 100, y: (r.y / height) * 100, w: (r.w / width) * 100, h: (r.h / height) * 100 })
    }
    strips.push({ year, count: own.length, at: (at / long) * 100, len: (len / long) * 100 })
    at += len
  })
  return { strips, pieces }
}
