---
title: "Building a small watch to see how it works"
description: "A getter and a setter are enough to notice a change. Fixing a bug in my old code shows what Vue's reactivity does for you."
category: frontend
date: 2020-01-01
updated: 2027-01-01
period: half
---

Sometimes you want to know that a value changed in a plain JavaScript object, outside any Vue component. My 2020 notes contain something I wrote for that. With tidier names, it looks like this.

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

Assigning a value runs `set`, so that is the place to tell others. The idea is right, but there is a bug.

## It never stores the value

After announcing a change, it copies `oldVal` into `newVal`. That is backwards. The new value never reaches `oldVal`, and two things go wrong.

- Assigning the same value again is announced as a change every time.
- Reading it always gives the empty string from the start.

I ran it. Assigning `'a'` twice announced two changes, and the value I read back was empty. A screen that used only the announced value would have seemed to work.

## Writing it again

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

Three things are different.

- **It stores first and announces after.** A listener that reads the value again gets the new one.
- **More than one place can watch.** In the old code, a second listener replaced the first.
- **You can stop.** Call the function that `watch` returns and the announcements end. You need this when leaving a screen.

`Object.is` treats `NaN` as equal to itself. With `!==`, `NaN` is different even from itself and would be announced forever.

## Adding to an array is silent

```js
const list = observable([])
const stop = list.watch((next, old) => console.log(old.length, '->', next.length))

list.value = [1]                    // 0 -> 1
list.value.push(2)                  // silent
list.value = [...list.value, 3]     // 2 -> 3

stop()
```

`push` changes the inside of the array and assigns nothing to `value`. `set` does not run, so nobody knows. Assign a new array and it is announced.

Vue 3 wraps objects in a `Proxy` and notices changes inside them. Vue 2 added a getter and a setter to each property that existed at the start, so it missed properties added later. That is why `Vue.set` was needed.

## What else Vue does for you

- It remembers which screen read which value, and redraws only those.
- If you change several values at once, it draws once.
- When a component goes away, its watchers go too.

So inside Vue, use `ref` and `watch` and do not write your own. In Vue 3, `ref` works in ordinary files outside components as well. I keep my own version as an exercise in seeing what happens inside, not as something to use.
