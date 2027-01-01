---
title: "When people still see the old screen after a deploy"
description: "What to do other than telling everyone to press Ctrl+Shift+R. Treat browser caches and already open pages as two separate problems."
category: frontend
date: 2021-01-01
updated: 2027-01-01
period: half
---

You deploy a fixed screen, and users still see the old one. Ctrl+Shift+R brings up the new one. You cannot teach that shortcut to everyone at every release.

There are two causes. Either the browser kept a copy of a file, or the page was opened before the deploy and is still running.

## Cache each kind of file differently

Vite and Vue CLI produce names such as `index-4f2a91.js`, which depend on the content. New content means a new name, so these files can be kept for a long time.

`index.html` always has the same name. It lists which JS files to load, so if this one is old, everything else is old too.

```nginx
location = /index.html {
    add_header Cache-Control "no-cache";
}

location /assets/ {
    add_header Cache-Control "public, max-age=31536000, immutable";
    try_files $uri =404;
}

location / {
    try_files $uri /index.html;
}
```

`no-cache` does not mean "do not store." It means "ask the server whether it has changed before using it." If it has not, nothing is downloaded again, so the cost is small.

It also matters that a missing file under `/assets/` does not return `index.html`. If you ask for JS and get HTML, you see the puzzling error `Unexpected token '<'`.

## Pages that are already open

A single-page app keeps running its old code for days if nobody refreshes. Cache settings cannot fix that.

Put a version in the build.

```js
// vite.config.js
export default {
  define: {
    __APP_VERSION__: JSON.stringify(process.env.APP_VERSION ?? 'dev'),
  },
}
```

Deploy a `version.json` with the same value, and compare the two when the user comes back to the tab.

```js
const checkVersion = async () => {
  const res = await fetch('/version.json', { cache: 'no-store' })
  if (!res.ok) return

  const { version } = await res.json()
  if (version !== __APP_VERSION__) updateAvailable.value = true
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') checkVersion()
})
```

If they differ, say that a new version is available and offer a refresh button. Do not refresh on your own. Whatever the person was typing would be lost.

Use the commit or build number for the version and do not edit it by hand. Sooner or later someone forgets, and the page and the server stop matching.

## When clicking a menu does nothing

If your app loads each screen separately, clicking a menu downloads that screen's file. If the deploy removed the old files, the download fails with a 404 and nothing happens. Vite sends an event for this.

```js
window.addEventListener('vite:preloadError', () => {
  updateAvailable.value = true
})
```

Leaving the old files in place for a while makes it rarer.

## The moment the server changes first

There will always be a period when an old page talks to a new server. If you make a new field required, or remove one still in use, that page breaks. Let the server accept old requests for a while and clean up once everyone has moved over.

## Checking after a deploy

- Do not check only in a private window. It has no cache, so it always shows the new screen.
- Keep a tab open from before the deploy, and click through its menus.
- Look at the response headers of `index.html` in the network tab.
