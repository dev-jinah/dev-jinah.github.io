---
title: "Adding and building third-party scripts"
description: "What async and defer do, when to use a tag manager, and how to write a script that other sites can include."
category: frontend
date: 2026-01-23
origin: ["https://velog.io/@jahappy/%EA%B0%9C%EB%B0%9C%EC%9E%90%EB%A5%BC-%EC%9C%84%ED%95%9C-%EC%9B%B9-%EC%8A%A4%ED%81%AC%EB%A6%BD%ED%8A%B8-%EC%82%BD%EC%9E%85-%EB%B0%8F-%EC%A0%9C%EC%9E%91-%EA%B8%B0%EC%88%A0-%EC%99%84%EB%B2%BD-%EC%A0%95%EB%A6%AC"]
---

Sooner or later every web developer is asked to "just add this script," for analytics, advertising or a chat widget. It looks like copy and paste, but it affects speed, security and maintenance.

## What happens when a browser meets a script

By default, the browser stops reading the HTML, downloads the script and runs it. You can change that.

| Method | Behaviour | Good for |
| --- | --- | --- |
| Plain script in `head` | Blocks the page while it loads and runs | Rarely a good idea |
| `async` | Runs as soon as it is downloaded, in any order | Independent tools, such as an ad pixel |
| `defer` | Runs after the HTML is parsed, in order | Scripts that need the page content |
| End of `body` | Runs after most of the page is parsed | Older code |

For your own scripts, `defer` is usually the right choice.

## Using a tag manager

If every script goes into the source code, each change needs a deployment. With Google Tag Manager, you add one container script and manage the rest from its web interface. Marketing teams can then make many changes themselves.

Your part is to send events through the data layer.

```javascript
window.dataLayer = window.dataLayer || [];
window.dataLayer.push({
  'event': 'purchase',
  'price': 50000
});
```

Agree on who may publish changes. A tag manager can run any script on your site, so treat access to it like access to the code.

## Writing a script for other sites

### Keep out of the global scope

Wrap the code in a function and expose a single object.

```javascript
(function(window, document) {
    'use strict';

    const MyTool = {
        init: function(config) {
            console.log("Loaded. ID:", config.id);
            this.bindEvents();
        },
        bindEvents: function() {
            document.addEventListener('click', (e) => {
                // track clicks on certain buttons
            });
        }
    };

    window.MyTool = MyTool;
})(window, document);
```

### Provide a loader

A small snippet lets other sites load your script without blocking the page.

```html
<script>
  (function(w, d, id) {
    w.MyToolConfig = { id: id };
    var s = d.createElement('script');
    s.async = true;
    s.src = 'https://cdn.example.com/my-tool.js';
    var f = d.getElementsByTagName('script')[0];
    f.parentNode.insertBefore(s, f);
  })(window, document, 'YOUR-ID-123');
</script>
```

## Before you release

1. **Content Security Policy.** Does the site allow scripts from this domain?
2. **Errors.** Will a failure in this script leave checkout and login working?
3. **Size.** Has it been minified with a tool such as Terser?
4. **Privacy.** Could it send passwords or other personal data to another server?

A script from outside runs with the same access as your own code. It deserves the same care.
