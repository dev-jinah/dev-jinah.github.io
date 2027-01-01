// 정확한 날짜 대신 반기만 보여 줄 때 쓴다 (frontmatter: period: half)
export const when = (date, half, en) => {
  if (!half) return date
  const year = date.slice(0, 4)
  const first = Number(date.slice(5, 7)) <= 6
  return en ? `${first ? 'Early' : 'Late'} ${year}` : `${year}년 ${first ? '상반기' : '하반기'}`
}
