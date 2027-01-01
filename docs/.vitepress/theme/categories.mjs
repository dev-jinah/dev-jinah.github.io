// 글의 category 값과 화면에 보일 이름
export const categories = [
  ['java-spring', 'Java·Spring', 'Java & Spring'],
  ['database', '데이터베이스', 'Databases'],
  ['batch-messaging', '배치와 메시징', 'Batch & messaging'],
  ['infra', '인프라·AWS', 'Infrastructure & AWS'],
  ['security', '보안·네트워크', 'Security & networking'],
  ['frontend', '프론트엔드', 'Frontend'],
  ['retrospective', '회고', 'Retrospective']
]
export const nameOf = (id, en) => categories.find((c) => c[0] === id)?.[en ? 2 : 1] ?? id
