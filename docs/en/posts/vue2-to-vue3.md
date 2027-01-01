---
title: "From Vue 2 to Vue 3: when to move, and in what order"
description: "Your UI library and the order of work decide the schedule, more than the syntax does. How to choose between all at once, step by step, and not at all."
category: frontend
date: 2022-11-05
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/207"]
---

When I started a new project with Vue 3 and Element Plus in 2022, I wrote that I had expected just a newer version and was thrown by how much the syntax had changed. In a new project, you simply learn it. Moving a Vue 2 service that is already running is a different matter.

## Why move

[Support for Vue 2](https://v2.vuejs.org/eol/) ended on December 31, 2023. It will not stop working tomorrow, but newly found security problems get no official fix. The libraries around it are leaving Vue 2 one by one as well. The longer you wait, the more there is to move.

"The new version is better" rarely earns time in a schedule. Talk about security, hiring, and the dates when your libraries drop support.

## Count first

```bash
npm ls vue
npx npm-check-updates --filter '/vue|element|vuetify|coreui|devextreme/'
grep -rnE '\$on\(|\$off\(|\$set\(|\$listeners|filters:|\.sync|slot-scope' src
```

The first two usually decide the schedule. The problem is the UI library more than your own code. If parts such as tables and date pickers depend on Vue 2 internals, you have to replace the whole library, and the screens will look different.

The third counts syntax that Vue 3 removed or changed. A hundred places take a few days. A thousand need a plan.

## What changed

```vue
<!-- Vue 2 -->
<UserPicker :user.sync="user" />
<p>{{ price | currency }}</p>

<!-- Vue 3 -->
<UserPicker v-model:user="user" />
<p>{{ currency(price) }}</p>
```

- Filters are gone. Use functions.
- `.sync` became `v-model` with a name.
- Passing events with `$on` is gone. Use a store or a small event library.
- `$set` is no longer needed.
- Pinia is recommended over Vuex for shared state.

You do not have to switch to the Composition API. The older style, the Options API, still works in Vue 3. If you upgrade the version and rewrite the code together, you cannot tell which one caused a problem.

## Three routes

| Route | Suits | Risk |
|---|---|---|
| All at once | Few screens, with tests | Nothing ships until it is done |
| Compatibility build | A lot of your own code, a simple UI library | Stuck if a library does not work with it |
| Address by address | Many screens, and features must keep coming | Two apps to run for a while |

`@vue/compat` is a build of Vue 3 that behaves like Vue 2. It warns you each time you use something that changed, so you can fix things one at a time. It may not work with UI libraries that use Vue's internals. Spend a day trying it before you decide.

Moving address by address splits the traffic in front.

```nginx
location /orders/ { proxy_pass http://vue3-app; }
location /       { proxy_pass http://vue2-app; }
```

Build new screens in Vue 3, and move old ones starting with those you change most. First decide how the two apps share the login and the menu. Accept, too, that the page reloads when someone moves between them.

## The order I recommend

1. Upgrade to 2.7, the last version of Vue 2. You can start using the Composition API there.
2. Remove the syntax that is going away while you are still on Vue 2, such as filters and event passing. These are small changes you can ship at once.
3. Cover the most important paths with automated tests.
4. Choose the UI library and try it on your most complicated screen.
5. Choose a route and move.

Steps 1 and 2 are needed whichever route you take, so you can do them while the decision is still open.

Starting with the easiest screen does not tell you whether you can finish. It is better to learn in the first week why the hardest one does not work.

## Deciding not to move

If the service will be retired soon, or only a few people use it internally, you may decide to stay. In that case, set the date when it goes away and write down how you will handle security problems until then. Some companies sell security fixes for Vue 2. Staying because you decided to is different from staying because nobody decided.
