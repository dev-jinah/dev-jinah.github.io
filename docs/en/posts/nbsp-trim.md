---
title: "The space that trim() would not remove: NBSP in Vue.js and Java"
description: "It looks like a normal space, but it is a different character. Here is how I clean it up on both sides."
category: frontend
date: 2026-01-15
origin: ["https://velog.io/@jahappy/%EB%88%88%EC%97%90-%EB%B3%B4%EC%9D%B4%EC%A7%80-%EC%95%8A%EB%8A%94-%EA%B3%B5%EB%B0%B1%EC%9D%98-%EC%8A%B5%EA%B2%A9-NBSP-%EC%9D%B4%EC%8A%88-%ED%95%B4%EA%B2%B0%EA%B8%B0-Vue.js-Java"]
---

Now and then a string comparison fails even though both values look the same, or a space survives `trim()`. In my case the culprit was a non-breaking space, or NBSP.

## What is an NBSP?

The space bar types U+0020. HTML's `&nbsp;` is U+00A0, a space that prevents a line break. They look the same on screen, but they are different characters.

It usually arrives when someone copies text from a web page, or when data from an outside API is saved without cleaning.

## trim() depends on the language

- **Java:** `trim()` removes characters up to U+0020, so an NBSP stays. `strip()` does not remove it either.
- **JavaScript:** `trim()` removes an NBSP at the start or end, but not one in the middle.

So a value can look clean in the browser and still fail a comparison on the server.

## Clean it on both sides

### Vue.js

```javascript
/**
 * Replaces special spaces with normal ones and tidies the result
 */
const normalizeText = (text) => {
  if (!text) return '';
  return text
    .replace(/\u00A0|&nbsp;/g, ' ') // 1. NBSP to a normal space
    .replace(/\s+/g, ' ')           // 2. Several spaces to one
    .trim();                        // 3. Remove both ends
};
```

`v-model.trim` uses JavaScript's `trim()`, so an NBSP in the middle or a literal `&nbsp;` is left behind. I run important values through a function like this before saving.

### Java

```java
public class TextUtils {
    public static String normalizeSpace(String text) {
        if (text == null) return null;

        return text.replace("\u00A0", " ")
                   .replace("&nbsp;", " ")
                   .trim();
    }
}
```

## Three things I keep in mind

1. **Replace, then trim.** Deleting an NBSP can join two words together. Turn it into a normal space first.
2. **Tidy the whole value.** Collapse repeated spaces at the same time.
3. **Check on the server as well.** Data does not always come through your own front end.

It is only one character, and you cannot even see it. That is what makes it so easy to miss.
