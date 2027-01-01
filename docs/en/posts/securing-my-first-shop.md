---
title: "Code review: the shoe shop I built in PHP in 2016"
description: "I reopened my first online shop, looked for security problems, and worked out how to fix them in Spring Boot."
category: security
date: 2016-07-11
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/30", "https://it1jina.tistory.com/31", "https://it1jina.tistory.com/32", "https://it1jina.tistory.com/34", "https://it1jina.tistory.com/35", "https://it1jina.tistory.com/37", "https://it1jina.tistory.com/38", "https://it1jina.tistory.com/43"]
---

In July 2016 I built a small shoe shop with HTML, PHP and MySQL. It had sign-up, login, a profile page, product registration and search. Then came the real lesson: attacking it.

I covered SQL injection in [my OWASP Top 10 post](./owasp-top-10-2016-to-2025), so here I review the rest as if it had landed in my queue today.

## 1. I trusted the name in the cookie

After a successful login, the member ID went into a cookie.

```php
setcookie("logN", $row['m_id'], time() + 60 * 60 * 24);
```

Every page used that cookie to decide who you were. Change the value to someone else's ID in the browser and you are logged in as them, with no password.

A cookie should hold only a random session ID, and the server should remember who it belongs to. Spring Security works this way by default. Set the cookie attributes as well.

```yaml
server:
  servlet:
    session:
      cookie:
        http-only: true
        secure: true
        same-site: lax
```

## 2. I thought nobody would find the admin page

My notes say, "type the link to the admin page directly." There was no link in the menu, but anyone who entered `prod_reg.php` could add products.

Hiding an address is not security. Check permission on every request.

```java
@Bean
SecurityFilterChain security(HttpSecurity http) throws Exception {
    return http
        .authorizeHttpRequests(auth -> auth
            .requestMatchers("/admin/**").hasRole("ADMIN")
            .requestMatchers("/", "/products/**", "/register", "/login").permitAll()
            .anyRequest().authenticated())
        .formLogin(Customizer.withDefaults())
        .build();
}
```

## 3. I never checked uploaded files

Product photos were saved in the web folder under the name the user sent. Upload a `.php` file, open its address, and the server runs it. That can hand over the whole server, which makes it the most serious problem here.

```java
private static final Map<String, String> ALLOWED =
        Map.of("image/jpeg", ".jpg", "image/png", ".png", "image/webp", ".webp");

public String save(MultipartFile file) throws IOException {
    byte[] bytes = file.getBytes();
    String type = imageTypeDetector.detect(bytes);     // look at the first bytes
    String extension = ALLOWED.get(type);
    if (extension == null) {
        throw new IllegalArgumentException("Unsupported image type.");
    }
    String name = UUID.randomUUID() + extension;       // never use the name we were given
    Files.write(uploadDir.resolve(name), bytes);       // outside the web folder
    return name;
}
```

I explain how to detect the type in [Handling image URLs without a file extension](./image-url-without-extension). Limit the file size too.

## 4. I printed input straight to the page

```php
echo $mname;
echo $maddr1;
```

Put a script in the name field and it runs in the browser of whoever opens that page. This is XSS. My home page even printed the cookie. Together with the first problem, an attacker could take over someone's login.

Vue's double curly braces and Thymeleaf's `th:text` escape values for you. Take care when you use `v-html` or `th:utext`, which do not.

## 5. The application connected as root

```php
$db_user = "root";
$db_passwd = "1234";
```

The same lines were on every page. One altered query was enough to reach the whole database. In class we put a `UNION` in the product search box and pulled out members' passwords and phone numbers.

Give the application an account with only the permissions it needs, and keep credentials in environment variables or a secret manager. If passwords are stored as hashes, a leak does far less damage.

## Review summary

| Problem | Risk | Fix |
| --- | --- | --- |
| Uploads not checked | Code runs on the server | Check the content, rename it, store it outside the web folder |
| Strings joined into SQL | Data stolen or changed | Bind values |
| Identity taken from a cookie | Login as another user | Server-side session |
| No admin check | Anyone can add products | Check the role on every request |
| Output not escaped | XSS | Use the template's default escaping |
| Connecting as root | Damage spreads to the whole database | A limited account |

Each one looks small. Put together, they make a path: steal member data through the search box, walk into the admin page, upload a file, and take the server.

Attacking code you wrote yourself makes it clear what each defence is for.
