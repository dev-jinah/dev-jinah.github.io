---
title: "Why the popup is empty only the first time"
description: "An edit popup opens blank the first time and works from the second. It makes sense once you know when Vue's watch runs."
category: frontend
date: 2020-01-01
updated: 2027-01-01
period: half
---

You pick a user, press Edit, and the popup should show the name and email. The first time, it is blank. Close it, open it with another user, and it works. A to-do list in my 2020 notes says, "Values do not appear when the form is opened for the first time."

```js
const props = defineProps({ user: Object })
const form = reactive({ name: '', email: '' })

watch(() => props.user, (user) => {
  form.name = user.name
  form.email = user.email
})
```

## watch runs when something changes

`watch` waits for a value to change. A value that was already there when the component was created has not changed. The popup opens, the component is created, and `user` is already in place, so nothing runs.

The second time, the component still exists and `user` changes, so it runs. That is where "only the first time" comes from.

## Run it the first time too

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

With `immediate: true` it also runs once at the start. A form for a new user has no `user` yet, so handle that case as well.

## Or create it fresh each time

For a popup there is a simpler way.

```vue
<UserForm v-if="open" :key="user.id" :user="user" @close="open = false" />
```

`v-if` creates the popup each time it opens, and the props fill in the first values. It disappears when closed, so nothing half-typed is left from last time. If the user can change while it stays open, the `:key` makes Vue create it again.

`v-show` only hides it. The component stays alive, and the problem above comes back.

## When you change a value and nothing runs

There is an opposite symptom. You definitely changed the value, and `watch` stays silent.

```js
const user = ref({ id: 1, name: 'Kim' })

watch(user, () => console.log('A'))
watch(user, () => console.log('B'), { deep: true })
watch(() => user.value.name, () => console.log('C'))

user.value.name = 'Lee'           // B, C
user.value = { id: 2, name: 'Park' } // A, B, C
```

When I ran this, watching a `ref` directly reacted only to replacing the whole object. To notice a change inside it, point to that value with a function or use `deep`. `deep` walks through everything inside, which is heavy for a large object. Pointing to the value you need is better.

## When you do not need watch

If a value is calculated from other values, use `computed`. Then there is no first time to think about. Keep `watch` for when a change means there is something to do, such as calling a server or saving.

When you check a screen, always look at the first opening after a refresh. During development you usually edit code with the popup already opened once, which is exactly how this gets missed.
