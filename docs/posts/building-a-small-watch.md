---
title: "watch를 직접 만들어 보며 이해하기"
description: "getter와 setter만으로 값이 바뀐 것을 알아챌 수 있다. 예전에 만든 코드의 버그를 고치면서 Vue의 반응성이 하는 일을 살펴봤다."
category: frontend
date: 2020-01-01
updated: 2027-01-01
period: half
---

Vue 컴포넌트 바깥의 일반 JavaScript 객체에서도 값이 바뀐 것을 알고 싶을 때가 있다. 2020년 필기에 직접 만들어 본 코드가 남아 있다. 이름만 정리하면 이렇다.

```js
const box = {
  oldVal: '',
  newVal: '',
  listener() {},
  set list(val) {
    this.newVal = val
    if (this.newVal !== this.oldVal) {
      this.listener(val)
      this.newVal = this.oldVal
    }
  },
  get list() {
    return this.oldVal
  },
  watch(fn) {
    this.listener = fn
  },
}
```

값을 넣는 순간 `set`이 실행되므로 거기서 알리면 된다. 생각은 맞는데 버그가 있다.

## 저장을 하지 않는다

값이 다르면 알린 다음 `newVal`에 `oldVal`을 넣는다. 반대로 됐다. 새 값이 `oldVal`에 들어가지 않으니 두 가지 문제가 생긴다.

- 같은 값을 다시 넣어도 매번 바뀌었다고 알린다.
- 값을 읽으면 늘 처음의 빈 문자열이 나온다.

실행해 보니 `'a'`를 두 번 넣었을 때 알림이 두 번 왔고, 읽은 값은 비어 있었다. 알림으로 받은 값만 쓰는 화면이었다면 겉으로는 잘 되는 것처럼 보였을 것이다.

## 다시 만들기

```js
export const observable = (initial) => {
  let value = initial
  const listeners = new Set()

  return {
    get value() {
      return value
    },
    set value(next) {
      if (Object.is(next, value)) return
      const old = value
      value = next
      listeners.forEach((fn) => fn(next, old))
    },
    watch(fn) {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
  }
}
```

달라진 점은 세 가지다.

- **저장하고 나서 알린다.** 알림을 받은 쪽에서 값을 다시 읽어도 새 값이 나온다.
- **여러 곳에서 지켜볼 수 있다.** 예전 코드는 두 번째로 등록하면 첫 번째가 사라졌다.
- **그만둘 수 있다.** `watch`가 돌려준 함수를 부르면 더 이상 알리지 않는다. 화면을 떠날 때 필요하다.

`Object.is`로 비교하면 `NaN`을 같은 값으로 본다. `!==`로 비교하면 `NaN`은 자기 자신과도 달라서 계속 바뀌었다고 나온다.

## 배열에 추가하면 조용하다

```js
const list = observable([])
const stop = list.watch((next, old) => console.log(old.length, '->', next.length))

list.value = [1]                    // 0 -> 1
list.value.push(2)                  // 조용하다
list.value = [...list.value, 3]     // 2 -> 3

stop()
```

`push`는 배열 안쪽을 바꿀 뿐 `value`에 새로 넣지 않는다. `set`이 실행되지 않으니 아무도 모른다. 새 배열을 만들어 넣으면 알린다.

Vue 3는 `Proxy`로 객체를 감싸서 안쪽의 변화까지 알아챈다. Vue 2는 처음에 있던 속성마다 getter와 setter를 붙이는 방식이라 나중에 추가한 속성을 몰랐다. `Vue.set`이 필요했던 이유다.

## Vue가 더 해 주는 일

- 어떤 화면이 어떤 값을 읽었는지 기억했다가 그 화면만 다시 그린다.
- 한 번에 여러 값을 바꾸면 모아서 한 번만 그린다.
- 컴포넌트가 사라지면 지켜보던 것도 정리한다.

그래서 Vue 안에서는 직접 만들지 않고 `ref`와 `watch`를 쓴다. Vue 3의 `ref`는 컴포넌트 바깥의 일반 파일에서도 쓸 수 있다. 직접 만들어 본 코드는 쓰기 위한 것보다 안에서 무슨 일이 일어나는지 알기 위한 연습으로 남긴다.
