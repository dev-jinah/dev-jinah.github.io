---
title: "CORS를 *로 열어도 될까"
description: "화면과 서버의 주소가 다르면 요청이 막힌다. 오류를 없애려고 모두 허용하기 전에 이 설정이 무엇을 지키는지 알아본다."
category: security
date: 2020-01-01
updated: 2027-01-01
period: half
---

화면은 `localhost:5173`, API는 `localhost:8080`에서 돌린다. 요청을 보내면 콘솔에 빨간 CORS 오류가 뜬다. 검색하면 가장 먼저 나오는 답이 이것이다.

```java
@CrossOrigin(origins = "*")
@PostMapping("/api/users")
public User save(@RequestBody UserForm form) { ... }
```

오류는 사라진다. 2020년 필기에도 이렇게 연 컨트롤러가 있다.

## 막은 것은 서버가 아니다

서버는 요청을 받아 처리하고 답까지 보냈을 수 있다. 브라우저가 그 답을 JavaScript에 넘겨주지 않은 것이다. 그래서 같은 주소를 Postman이나 `curl`로 부르면 잘 된다.

브라우저는 왜 막을까? 내가 로그인한 사이트가 있고, 다른 탭에서 나쁜 사이트를 열었다고 하자. 그 사이트의 코드가 내 로그인 상태로 요청을 보내 결과를 읽어 가면 곤란하다. 브라우저는 다른 출처의 답을 기본으로 막고, 서버가 허락한 출처에만 열어 준다.

CORS 설정은 이 보호를 푸는 목록이다. 보안 기능을 추가하는 설정으로 오해하기 쉽다.

## *가 괜찮을 때와 아닐 때

누구에게나 보여 주는 공개 데이터라면 `*`로 열어도 된다.

로그인이 필요한 API는 다르다. 쿠키를 함께 보내려면 `allowCredentials(true)`가 필요한데, 이때 `*`는 쓸 수 없다. Spring도 실행 중에 오류를 낸다. 여기서 `allowedOriginPatterns("*")`로 바꾸면 오류가 사라지지만, 모든 사이트에 로그인된 답을 읽게 해 주는 설정이 된다. 가장 피해야 하는 조합이다.

내부망에서만 쓰는 서버라도 마찬가지다. 직원의 브라우저는 내부망과 인터넷에 모두 연결돼 있다.

## 허용할 주소를 적는다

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

주소는 환경마다 다르므로 설정으로 뺀다. 출처는 프로토콜, 주소, 포트를 합친 것이라 `http`와 `https`도 서로 다르다. 끝에 `/`를 붙이면 맞지 않는다.

Spring Security를 쓴다면 그쪽에서도 CORS를 켜야 한다. 브라우저가 먼저 보내는 확인 요청에는 로그인 정보가 없어서, 인증을 먼저 검사하면 거기서 401로 막힌다.

## 아예 필요 없게 만들기

개발할 때는 개발 서버가 대신 전달하게 하면 된다.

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

브라우저가 보기에는 같은 주소라서 CORS가 생기지 않는다. 운영에서도 Nginx가 `/`는 화면으로, `/api`는 서버로 보내게 하면 설정할 것이 없다. 화면과 API를 함께 운영한다면 이 방법이 가장 단순하다.

## 확인하기

```bash
curl -i -X OPTIONS https://api.example.com/api/users \
  -H 'Origin: https://app.example.com' \
  -H 'Access-Control-Request-Method: POST'
```

답에 `Access-Control-Allow-Origin`이 있는지 본다. 허용하지 않은 주소로 바꿔서 한 번 더 보내고, 그때는 없어야 한다.

CORS를 잘 설정해도 권한 확인은 따로 해야 한다. 브라우저를 거치지 않는 요청에는 아무 영향이 없기 때문이다.
