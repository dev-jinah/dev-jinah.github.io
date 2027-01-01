---
title: "Is it safe to open CORS to everyone?"
description: "Requests are blocked when the page and the API have different addresses. Before allowing everything to make the error go away, see what this setting protects."
category: security
date: 2020-01-01
updated: 2027-01-01
period: half
---

Your page runs on `localhost:5173` and your API on `localhost:8080`. You send a request and a red CORS error appears in the console. The first answer a search gives you is this.

```java
@CrossOrigin(origins = "*")
@PostMapping("/api/users")
public User save(@RequestBody UserForm form) { ... }
```

The error goes away. My 2020 notes have a controller opened in just this way.

## The server is not what blocked you

The server may well have handled the request and sent an answer. The browser refused to hand that answer to your JavaScript. That is why the same address works from Postman or `curl`.

Why does the browser do this? Suppose you are logged in to one site and open a malicious one in another tab. You would not want its code to send requests with your login and read the results. So the browser blocks answers from other origins by default, and opens them only to origins the server allows.

A CORS setting is a list of exceptions to that protection. It is easy to mistake it for something that adds security.

## When * is fine, and when it is not

For public data that anyone may see, `*` is fine.

An API that needs a login is different. Sending cookies requires `allowCredentials(true)`, and `*` is not allowed with it. Spring throws an error at run time. Change it to `allowedOriginPatterns("*")` and the error goes away, but now every site can read answers meant for a logged-in user. Avoid this combination above all.

It is no better on a server used only inside a private network. A colleague's browser is connected to that network and the internet at the same time.

## List the addresses you allow

```java
@Configuration
public class WebConfig implements WebMvcConfigurer {

    @Value("${app.allowed-origins:}")
    private String[] allowedOrigins;

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/**")
                .allowedOrigins(allowedOrigins)
                .allowedMethods("GET", "POST", "PUT", "DELETE")
                .allowCredentials(true)
                .maxAge(3600);
    }
}
```

The addresses differ by environment, so keep them in configuration. An origin is the protocol, host and port together, which makes `http` and `https` different. A trailing `/` stops it from matching.

If you use Spring Security, turn on CORS there too. The browser's preliminary request carries no login, so if authentication is checked first, it is rejected with a 401.

## Or make it unnecessary

During development, let the dev server pass requests along.

```js
// vite.config.js
export default {
  server: {
    proxy: {
      '/api': 'http://localhost:8080',
    },
  },
}
```

To the browser it is all one address, so CORS never comes up. In production, have Nginx send `/` to the page and `/api` to the server, and there is nothing to configure. If you run both yourself, this is the simplest way.

## Check it

```bash
curl -i -X OPTIONS https://api.example.com/api/users \
  -H 'Origin: https://app.example.com' \
  -H 'Access-Control-Request-Method: POST'
```

Look for `Access-Control-Allow-Origin` in the answer. Then try again with an address you did not allow, and make sure it is missing.

Even with CORS set up well, you still have to check permissions. It has no effect on requests that do not come from a browser.
