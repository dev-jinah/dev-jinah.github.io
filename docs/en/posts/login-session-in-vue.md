---
title: "Why do users get thrown back to the login page?"
description: "Sending every error to the login page loses people's work. Handling 401, 403 and 504 separately with Vue and axios."
category: frontend
date: 2024-01-01
updated: 2027-01-01
period: half
---

You write a long post and press save. The login page appears. You log in again, and your text is gone. The session had not even ended. The server was just slow for a moment, and the code sends every error to the login page.

## Each status code needs its own response

| Code | Meaning | What the page should do |
| --- | --- | --- |
| 401 | We do not know who you are | Refresh the token, then log in if that fails |
| 403 | We know you, but you may not do this | Say so. Logging in again changes nothing |
| 502, 503, 504 | A problem on the server side | Keep the page as it is and offer a retry |
| No response | A network problem | Ask the user to check the connection |

If a 403 leads to the login page, people log in, get another 403 and log in again.

## Refresh only once

If a page calls five APIs at the same time, you get five 401s. If each one refreshes, the first uses up the refresh token and the others may fail. Let them all wait for the same refresh.

```js
let refreshing = null

function refreshOnce() {
  refreshing ??= api.post('/auth/refresh', null, { skipRefresh: true })
    .finally(() => { refreshing = null })
  return refreshing
}

api.interceptors.response.use(
  response => response,
  async error => {
    const { config, response } = error
    if (response?.status !== 401 || config.skipRefresh || config.retried) {
      throw error
    }
    config.retried = true
    try {
      await refreshOnce()
    } catch (refreshError) {
      if (refreshError.response?.status === 401) goToLogin()
      throw refreshError
    }
    return api(config)
  }
)
```

- Without `retried`, a 401 that continues after the refresh would repeat forever.
- If the refresh itself fails with a 504, do not go to the login page. The session may still be alive.
- For requests that must not run twice, such as payments or messages, make sure the server does nothing before it returns 401.

## Check the return address

After login, send people back to the page they were on. Trusting that address is dangerous. With a link containing `?returnUrl=https://evil.example`, an attacker can take someone who logged in on your site straight to a fake one.

```js
export function safeReturnUrl(value, origin = location.origin) {
  try {
    const url = new URL(value, origin)
    return url.origin === origin ? url.pathname + url.search + url.hash : '/'
  } catch {
    return '/'
  }
}
```

Checking that it starts with `/` is not enough. `//evil.example` starts with one too, and leads to another site.

## Protect unfinished work

If you must go to the login page, save the form to `sessionStorage` first. Never save passwords or card numbers. Another option is to show the login form on top of the current page.

## Hiding a button is only a convenience

Hiding buttons that a user cannot use avoids confusion. The API still has to check for itself, because anyone can find the address behind a hidden button.

## What to try

Delete the token in developer tools and press save. Stop the server and press save. Open a page directly with an account that lacks permission. If the text is still there all three times, it works.
