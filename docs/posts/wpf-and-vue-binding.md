---
title: "WPF를 하다가 Vue를 만났을 때: 데이터 바인딩 비교"
description: "데스크톱 화면과 웹 화면을 만드는 도구인데 생각하는 방식이 닮았다. 그대로 옮겨 온 것과 새로 배워야 했던 것."
category: frontend
date: 2020-01-01
updated: 2027-01-01
period: half
---

C#으로 윈도우 프로그램의 화면을 만들다가 웹 화면을 Vue로 만들게 됐다. 언어도 화면도 다른데 처음 본 Vue 코드가 생각보다 낯설지 않았다. 둘 다 "데이터를 바꾸면 화면이 따라온다"는 생각으로 만들어졌기 때문이다.

## 같은 화면을 두 가지로

검색어를 입력하고 버튼을 누르면 목록이 나오는 화면이다. WPF는 화면을 XAML로 적는다.

```xml
<TextBox Text="{Binding Keyword, UpdateSourceTrigger=PropertyChanged}" />
<Button Content="Search" Command="{Binding SearchCommand}" />
<ListBox ItemsSource="{Binding Results}" />
```

데이터는 ViewModel에 둔다.

```csharp
public class SearchViewModel : INotifyPropertyChanged
{
    private string keyword = "";

    public string Keyword
    {
        get => keyword;
        set
        {
            if (keyword == value) return;
            keyword = value;
            PropertyChanged?.Invoke(this,
                new PropertyChangedEventArgs(nameof(Keyword)));
        }
    }

    public ObservableCollection<string> Results { get; } = new();

    public event PropertyChangedEventHandler? PropertyChanged;
}
```

Vue에서는 이렇게 쓴다.

```vue
<script setup>
import { ref } from 'vue'

const keyword = ref('')
const results = ref([])

const search = async () => {
  results.value = await fetchResults(keyword.value)
}
</script>

<template>
  <input v-model="keyword">
  <button @click="search">Search</button>
  <ul>
    <li v-for="item in results" :key="item.id">{{ item.name }}</li>
  </ul>
</template>
```

## 그대로 통하는 것

| WPF | Vue |
|---|---|
| `{Binding Keyword}` | `v-model="keyword"` |
| `ItemsSource` | `v-for` |
| `Command` | `@click` |
| `INotifyPropertyChanged` | `ref`, `reactive` |
| 값 변환기(Converter) | `computed`, 함수 |
| `DependencyProperty` | `props` |

화면의 글자를 직접 바꾸지 않고 데이터만 바꾼다는 습관이 가장 큰 도움이 된다. jQuery에서 넘어왔다면 이 부분을 새로 익혀야 했을 것이다.

## 알리는 일을 누가 하는가

WPF에서는 값이 바뀌었다고 직접 알려야 한다. `PropertyChanged`를 부르지 않으면 데이터는 바뀌었는데 화면은 그대로다. 목록도 `List`를 쓰면 추가한 항목이 나타나지 않고 `ObservableCollection`을 써야 한다.

Vue는 `ref`로 감싼 값을 지켜보다가 알아서 화면을 바꾼다. 쓰는 코드가 훨씬 줄어든다.

Vue에서도 화면이 바뀌지 않는 경우가 있다. `reactive` 객체에서 값을 꺼내 일반 변수에 담으면 연결이 끊어진다. WPF에서 알림을 빠뜨린 것과 증상이 같아서 "누가 이 변화를 알려 주는가"를 물으면 금방 찾는다.

## 데이터가 흐르는 방향

WPF의 `TwoWay` 바인딩에 익숙하면 자식 화면에서 부모의 값을 바로 바꾸고 싶어진다. Vue의 `props`는 위에서 아래로만 흐른다. 자식은 바꿔 달라고 알리고, 바꾸는 일은 부모가 한다.

처음에는 번거롭게 느껴지지만 값이 이상할 때 찾을 곳이 줄어든다. 바꾸는 곳이 부모 하나이기 때문이다.

## 새로 배워야 하는 것

- **데이터가 멀리 있다.** 서버에 묻고 기다려야 한다. 기다리는 중, 실패, 결과 없음을 모두 화면으로 만들어야 한다.
- **새로고침.** 사용자는 언제든 새로고침을 누르고, 메모리에 있던 값은 사라진다. 검색 조건을 주소에 넣을지 정해야 한다.
- **화면 크기.** 창 크기가 정해진 프로그램과 달리 어떤 너비로 열릴지 모른다.
- **코드가 공개된다.** 브라우저로 보낸 코드는 누구나 읽는다. 비밀 값을 넣지 않고, 권한은 서버에서 확인한다.

마지막이 가장 중요하다. 설치해서 쓰는 프로그램에서도 안전한 생각은 아니었지만, 웹에서는 버튼을 숨긴 것만으로 아무것도 막지 못한다.
