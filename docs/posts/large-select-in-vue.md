---
title: "선택 상자에 항목이 만 개라면"
description: "수정 화면을 열 때마다 모든 항목을 불러오는 대신 검색해서 가져오기. 늦게 온 응답, 한글 입력, 엔터 키까지 챙긴다."
category: frontend
date: 2023-07-01
updated: 2027-01-01
period: half
---

상품을 고치려고 화면을 여는데 몇 초가 걸린다. 상품 정보는 금방 오는데 브랜드 선택 상자를 채우려고 브랜드 만 개를 모두 불러오기 때문이다. 처음 만들 때는 서른 개였을 것이다.

## 처음에는 필요한 것만

수정 화면에 꼭 필요한 것은 **지금 선택된 브랜드 하나**다. 그것만 먼저 보여 주고, 사용자가 상자를 열었을 때 나머지를 찾는다.

서버에는 이름 검색과 최대 개수가 있는 API를 둔다. 필요한 것은 번호와 이름뿐이다.

## 검색해서 가져오기

```js
import { onScopeDispose, ref, watch } from 'vue'

export function useRemoteOptions(search, delay = 250) {
  const keyword = ref('')
  const options = ref([])
  const loading = ref(false)
  const failed = ref(false)
  let timer
  let controller

  watch(keyword, value => {
    clearTimeout(timer)
    controller?.abort()
    controller = undefined
    timer = setTimeout(async () => {
      const current = (controller = new AbortController())
      loading.value = true
      failed.value = false
      try {
        const result = await search(value, current.signal)
        if (controller === current) options.value = result
      } catch {
        if (controller === current) failed.value = true
      } finally {
        if (controller === current) loading.value = false
      }
    }, delay)
  }, { immediate: true })

  onScopeDispose(() => {
    clearTimeout(timer)
    controller?.abort()
  })

  return { keyword, options, loading, failed }
}
```

- **잠깐 기다렸다 부른다.** 글자를 칠 때마다 부르면 "머그컵" 한 번에 요청이 여러 번 나간다.
- **늦게 온 응답을 버린다.** "머"의 응답이 "머그컵"의 응답보다 늦게 오면 엉뚱한 목록이 보인다.
- **실패를 빈 목록으로 보여 주지 않는다.** "결과 없음"과 "불러오지 못함"은 다르다.

## 이미 선택된 값

검색 결과에는 지금 선택된 브랜드가 없을 수 있다. 결과만 보여 주면 선택이 풀린 것처럼 보인다. 선택한 값은 따로 들고 있다가 항상 함께 보여 준다.

같은 값을 다시 골랐을 때도 확인한다. 바뀐 것이 없는데 관련 정보를 다시 불러오면 로딩이 끝나지 않는 경우가 있다. 이전 값과 같으면 아무것도 하지 않는다.

## 엔터를 눌렀더니 저장돼 버렸다

선택 창에서 엔터로 항목을 추가하려고 했는데 뒤의 폼까지 저장되거나 화면이 새로고침될 때가 있다.

```html
<form @submit.prevent="save">
  <button type="button" @click="openPicker">…</button>
  <button type="submit">…</button>
</form>
```

`<form>` 안의 버튼은 `type`을 적지 않으면 저장 버튼이 된다. 저장이 아닌 버튼에는 모두 `type="button"`을 적는다.

한글을 입력할 때는 하나가 더 있다. 글자를 조합하는 중에 누른 엔터는 글자를 확정하는 엔터다. 이것까지 처리하면 마지막 글자가 두 번 들어가기도 한다.

```js
function onEnter(event) {
  if (event.isComposing) return
  event.preventDefault()
  addItem()
}
```

영어로만 테스트하면 절대 찾지 못하는 버그다.

## 목록 화면도 마찬가지

한 번에 1,000개를 보여 주는 표는 아무도 끝까지 보지 않는다. 20개로 시작하고 검색과 페이지를 준다. 찾는 것이 빨라지면 많이 보여 줄 이유도 줄어든다.

## 키보드로도 되는지

직접 만든 선택 상자는 키보드와 화면 낭독기에서 잘 안 되는 경우가 많다. 방향키로 움직이고, 엔터로 고르고, Esc로 닫을 수 있는지 확인한다. 자신이 없다면 접근성이 검증된 라이브러리를 쓰는 편이 낫다.
