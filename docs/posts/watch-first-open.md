---
title: "팝업을 처음 열 때만 값이 비어 있는 이유"
description: "수정 팝업을 처음 열면 빈칸이고 두 번째부터는 잘 나온다. Vue의 watch가 언제 실행되는지 알면 풀린다."
category: frontend
date: 2020-01-01
updated: 2027-01-01
period: half
---

목록에서 사용자를 고르고 수정을 누르면 팝업에 이름과 이메일이 채워져야 한다. 그런데 처음 열면 비어 있다. 닫았다가 다른 사용자로 열면 잘 나온다. 2020년 필기의 할 일 목록에 "등록, 수정을 처음 열 때 값이 보이지 않는 현상"이라고 적혀 있다.

```js
const props = defineProps({ user: Object })
const form = reactive({ name: '', email: '' })

watch(() => props.user, (user) => {
  form.name = user.name
  form.email = user.email
})
```

## watch는 바뀔 때 실행된다

`watch`는 값을 지켜보다가 바뀌면 실행된다. 컴포넌트가 만들어질 때 이미 들어 있던 값은 바뀐 것이 아니다. 팝업이 처음 열리면서 컴포넌트가 만들어지고, 그때 `user`는 벌써 들어 있다. 그래서 실행되지 않는다.

두 번째에는 컴포넌트가 남아 있는 상태에서 `user`가 바뀌므로 실행된다. "처음만 안 된다"는 증상은 여기서 나온다.

## 처음에도 실행하기

```js
watch(
  () => props.user,
  (user) => {
    form.name = user?.name ?? ''
    form.email = user?.email ?? ''
  },
  { immediate: true },
)
```

`immediate: true`를 주면 만들어질 때 한 번 실행한다. 새로 등록할 때는 `user`가 없으므로 그 경우도 함께 처리한다.

## 열 때마다 새로 만들기

팝업이라면 더 간단한 방법이 있다.

```vue
<UserForm v-if="open" :key="user.id" :user="user" @close="open = false" />
```

`v-if`로 열 때마다 새로 만들고 `props`로 첫 값을 채운다. 닫으면 사라지므로 지난번에 입력하다 만 값이 남는 문제도 없다. 열어 둔 채 다른 사용자로 바꿀 수 있는 화면이라면 `:key`가 바뀔 때 다시 만들어진다.

`v-show`는 숨기기만 한다. 컴포넌트가 계속 살아 있어서 위의 문제가 그대로 생긴다.

## 바꿨는데 실행되지 않을 때

반대의 증상도 있다. 분명히 값을 바꿨는데 `watch`가 조용하다.

```js
const user = ref({ id: 1, name: 'Kim' })

watch(user, () => console.log('A'))
watch(user, () => console.log('B'), { deep: true })
watch(() => user.value.name, () => console.log('C'))

user.value.name = 'Lee'           // B, C
user.value = { id: 2, name: 'Park' } // A, B, C
```

실행해 보면 `ref`를 그대로 지켜볼 때는 통째로 바꿔야 실행된다. 안쪽의 값 하나만 바뀌는 것까지 알고 싶으면 그 값을 함수로 지정하거나 `deep`을 준다. `deep`은 안쪽을 모두 살펴보므로 큰 객체에는 부담이 된다. 필요한 값만 지정하는 편이 낫다.

## watch가 필요 없는 경우

다른 값에서 계산되는 값이라면 `computed`를 쓴다. 처음과 나중을 나눠 생각하지 않아도 된다. `watch`는 서버에 요청하거나 저장하는 것처럼 값이 바뀌었을 때 할 일이 있는 경우에 쓴다.

화면을 확인할 때는 새로고침한 직후의 첫 번째 열기를 꼭 본다. 개발하는 동안에는 이미 한 번 연 상태로 코드를 고치는 일이 많아 이 문제를 놓치기 쉽다.
