---
title: "What if a select box has ten thousand options?"
description: "Search for options instead of loading them all when a form opens. Also late responses, Korean input and the Enter key."
category: frontend
date: 2023-07-01
updated: 2027-01-01
period: half
---

Opening a product to edit it takes several seconds. The product arrives quickly, but the page also loads ten thousand brands to fill a select box. There were probably thirty when it was built.

## Load only what you need first

To show the form, you need **the one brand that is selected**. Show that, and look for the others when the user opens the box.

On the server, offer an API with a name search and a maximum count. It only needs to return IDs and names.

## Searching for options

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

- **Wait a moment before calling.** Otherwise one word sends a request for every letter.
- **Ignore late responses.** If the answer for "m" arrives after the answer for "mug", the wrong list appears.
- **Do not show a failure as an empty list.** "No results" and "could not load" are different.

## The value already selected

The search results may not include the current brand. If you show only the results, it looks as if the choice was lost. Keep the selected value separately and always show it.

Check what happens when someone picks the same value again. If that reloads related data although nothing changed, the page can get stuck loading. If the value is the same, do nothing.

## I pressed Enter and it saved the form

You press Enter in a dialog to add an item, and the form behind it is submitted or the page reloads.

```html
<form @submit.prevent="save">
  <button type="button" @click="openPicker">…</button>
  <button type="submit">…</button>
</form>
```

Inside a `<form>`, a button without a `type` is a submit button. Write `type="button"` on every button that does not save.

Korean, Japanese and Chinese input adds one more case. While a character is being composed, Enter only confirms it. If you handle that as well, the last character may be added twice.

```js
function onEnter(event) {
  if (event.isComposing) return
  event.preventDefault()
  addItem()
}
```

You will never find this bug if you test only in English.

## The same goes for list pages

Nobody reads a table of 1,000 rows to the end. Start with 20, and offer search and pages. When finding things is quick, there is less reason to show so many.

## Does it work with a keyboard?

Home-made select boxes often fail with keyboards and screen readers. Check that arrow keys move, Enter selects and Esc closes. If you are not sure, use a library with proven accessibility.
