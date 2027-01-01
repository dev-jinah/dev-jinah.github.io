---
title: "조회하는 동안 화면이 멈추지 않게 하기"
description: "그룹을 누르면 창이 하얗게 굳는다. 화면을 그리는 스레드에 일을 시키지 않는 방법과 늦게 온 결과가 덮어쓰는 문제."
category: frontend
date: 2019-07-01
updated: 2027-01-01
period: half
---

왼쪽에서 그룹을 고르면 오른쪽에 목록이 나오는 화면이 있다. 데이터가 많은 그룹을 누르면 창이 굳고 "응답 없음"이 뜬다. 몇 초 뒤에는 아무 일 없던 것처럼 목록이 나온다.

## 화면을 그리는 스레드는 하나다

WPF에서 버튼을 눌렀을 때 실행되는 코드는 화면을 그리는 스레드에서 돈다. 거기서 3초 걸리는 조회를 하면 3초 동안 아무것도 그리지 못한다. 창을 옮겨도 움직이지 않는다.

오래 걸리는 일은 다른 스레드로 보내고 결과만 받아서 그린다.

```csharp
private async void Search_Click(object sender, RoutedEventArgs e)
{
    SearchButton.IsEnabled = false;
    try
    {
        var items = await Task.Run(() => LoadItems());

        Items.Clear();
        foreach (var item in items) Items.Add(item);
    }
    catch (Exception ex)
    {
        ShowError(ex);
    }
    finally
    {
        SearchButton.IsEnabled = true;
    }
}
```

`await` 다음 줄부터는 다시 화면 스레드에서 실행된다. 그래서 목록을 안전하게 바꿀 수 있다. `Task.Run` 안에서 화면의 목록을 건드리면 다른 스레드에서 고칠 수 없다는 오류가 난다. 안에서는 데이터만 만들고 화면은 밖에서 바꾼다.

버튼의 이벤트 메서드는 `async void`를 쓸 수밖에 없다. 여기서 놓친 예외는 바깥에서 잡을 수 없어 프로그램이 꺼진다. 꼭 안에서 잡는다.

## 늦게 온 결과가 덮어쓴다

화면이 멈추지 않으면 새로운 문제가 생긴다. 사용자가 A 그룹을 누르고 기다리는 동안 B 그룹을 누를 수 있다. B의 결과가 먼저 오고 A의 결과가 나중에 오면, B를 골랐는데 A의 목록이 보인다.

멈춰 있을 때는 생기지 않던 일이다. 마지막에 고른 것의 결과만 쓰도록 이전 요청을 취소한다.

## Vue에서도 같은 순서

브라우저의 `fetch`는 기다리는 동안 화면을 막지 않는다. 그래도 늦게 온 결과가 덮어쓰는 문제는 그대로 있다.

```js
import { onUnmounted } from 'vue'

let controller

const select = async (groupId) => {
  controller?.abort()
  const current = new AbortController()
  controller = current

  try {
    const res = await fetch(`/api/groups/${groupId}/items`, {
      signal: current.signal,
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    items.value = await res.json()
  } catch (e) {
    if (!current.signal.aborted) error.value = e
  }
}

onUnmounted(() => controller?.abort())
```

새로 고를 때마다 앞의 요청을 취소한다. 취소해서 생긴 오류는 실패가 아니므로 보여 주지 않는다. 화면을 떠날 때도 취소한다.

브라우저에서도 화면이 굳을 때가 있다. 받은 수만 건을 반복문으로 계산하거나 한 번에 그릴 때다. 이때는 `async`를 붙여도 소용없다. 계산은 여전히 같은 스레드에서 하기 때문이다. 서버에서 나눠 받거나, 보이는 부분만 그리거나, 무거운 계산은 Web Worker로 보낸다.

## 기다리는 동안 보여 줄 것

- 금방 끝나는 조회라면 로딩 표시가 잠깐 깜빡여 오히려 거슬린다. 0.3초쯤 지난 뒤에 보여 준다.
- 저장 버튼은 끝날 때까지 누를 수 없게 한다. 두 번 저장되는 일을 줄인다.
- 실패하면 이전 목록을 그대로 둘지 비울지 정한다. 비운다면 결과가 없는 것과 실패한 것을 구별해서 보여 준다.

빠르게 만드는 일도 필요하다. 다른 스레드로 보낸 3초는 여전히 3초다.
