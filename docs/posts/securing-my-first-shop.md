---
title: "2016년에 PHP로 만든 신발 가게, 지금 코드 리뷰를 한다면"
description: "회원가입부터 상품 등록까지 처음 만든 쇼핑몰의 코드를 다시 열어 취약점을 찾고 Spring Boot로 고쳐 본다."
category: security
date: 2016-07-11
updated: 2027-01-01
origin: ["https://it1jina.tistory.com/30", "https://it1jina.tistory.com/31", "https://it1jina.tistory.com/32", "https://it1jina.tistory.com/34", "https://it1jina.tistory.com/35", "https://it1jina.tistory.com/37", "https://it1jina.tistory.com/38", "https://it1jina.tistory.com/43"]
---

2016년 7월, HTML과 PHP, MySQL로 작은 신발 가게를 만들었다. 회원가입, 로그인, 마이페이지, 상품 등록, 상품 검색까지 들어 있다. 만든 다음에는 그 사이트를 직접 공격해 보는 것이 수업이었다.

SQL Injection은 [OWASP Top 10 글](./owasp-top-10-2016-to-2025)에서 다뤘으니, 여기서는 나머지를 코드 리뷰하듯 살펴본다.

## 1. 쿠키에 적힌 이름을 그대로 믿었다

로그인에 성공하면 회원 ID를 쿠키에 넣었다.

```php
setcookie("logN", $row['m_id'], time() + 60 * 60 * 24);
```

다음 페이지는 이 쿠키만 보고 누구인지 정했다. 브라우저에서 쿠키 값을 다른 사람의 ID로 바꾸면 그 사람으로 로그인된다. 비밀번호도 필요 없다.

쿠키에는 의미 없는 무작위 세션 ID만 넣고, 누구인지는 서버가 기억해야 한다. Spring Security의 기본 방식이 이렇다. 쿠키 속성도 함께 챙긴다.

```yaml
server:
  servlet:
    session:
      cookie:
        http-only: true
        secure: true
        same-site: lax
```

## 2. 관리자 페이지는 주소를 아는 사람만 들어온다고 생각했다

필기에는 "관리자 전용 접속 페이지의 링크를 직접 입력"이라고 적혀 있다. 메뉴에 링크가 없을 뿐, `prod_reg.php`를 입력하면 누구나 상품을 등록할 수 있었다.

주소를 숨기는 것은 보안이 아니다. 요청마다 권한을 확인해야 한다.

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

## 3. 올린 파일을 검사하지 않았다

상품 사진은 사용자가 보낸 이름 그대로 웹 폴더에 저장했다. 사진 대신 `.php` 파일을 올리고 그 주소를 열면 서버에서 코드가 실행된다. 서버 전체를 넘겨줄 수 있는 문제라 이 코드에서 가장 위험한 부분이다.

```java
private static final Map<String, String> ALLOWED =
        Map.of("image/jpeg", ".jpg", "image/png", ".png", "image/webp", ".webp");

public String save(MultipartFile file) throws IOException {
    byte[] bytes = file.getBytes();
    String type = imageTypeDetector.detect(bytes);     // 파일 앞부분으로 판별
    String extension = ALLOWED.get(type);
    if (extension == null) {
        throw new IllegalArgumentException("지원하지 않는 이미지 형식입니다.");
    }
    String name = UUID.randomUUID() + extension;       // 사용자가 준 이름은 쓰지 않는다
    Files.write(uploadDir.resolve(name), bytes);       // 웹 폴더 밖에 저장
    return name;
}
```

파일 형식을 판별하는 방법은 [확장자 없는 이미지 URL 처리하기](./image-url-without-extension)에 적어 두었다. 크기 제한도 꼭 둔다.

## 4. 입력값을 화면에 그대로 내보냈다

```php
echo $mname;
echo $maddr1;
```

이름 칸에 스크립트를 넣으면 그 페이지를 여는 사람의 브라우저에서 실행된다. XSS다. 첫 화면에서 쿠키를 출력하는 코드까지 있었으니, 1번 문제와 합쳐지면 다른 사람의 로그인 정보를 가져갈 수 있다.

Vue의 이중 중괄호나 Thymeleaf의 `th:text`는 자동으로 이스케이프한다. `v-html`이나 `th:utext`를 쓸 때만 주의하면 된다.

## 5. DB에 root로 접속했다

```php
$db_user = "root";
$db_passwd = "1234";
```

페이지마다 같은 코드가 들어 있었다. 공격자가 쿼리 하나만 바꿔도 DB 전체를 쓸 수 있다. 실제로 수업에서는 상품 검색 칸에 `UNION`을 넣어 회원의 비밀번호와 전화번호를 꺼내 봤다.

애플리케이션 계정에는 필요한 권한만 주고, 접속 정보는 환경 변수나 비밀 관리 도구에 둔다. 비밀번호를 해시로 저장했다면 새어 나가더라도 피해가 훨씬 작다.

## 리뷰 결과

| 문제 | 위험 | 고치는 방법 |
| --- | --- | --- |
| 업로드 파일 검사 없음 | 서버에서 코드 실행 | 내용으로 판별, 이름 새로 짓기, 웹 폴더 밖에 저장 |
| 쿼리에 문자열 연결 | DB 유출과 변조 | 값 바인딩 |
| 쿠키로 사용자 판단 | 다른 사람으로 로그인 | 서버 세션 |
| 관리자 권한 확인 없음 | 누구나 상품 등록 | 요청마다 역할 확인 |
| 출력 이스케이프 없음 | XSS | 템플릿의 기본 이스케이프 |
| root 계정 사용 | 피해가 DB 전체로 확대 | 최소 권한 계정 |

하나하나는 작은 실수처럼 보여도 이어 붙이면 커진다. 검색 칸 하나로 회원 정보를 꺼내고, 관리자 페이지로 들어가, 파일을 올려 서버를 가져가는 길이 완성된다.

만들어 본 코드를 직접 공격해 보면 각각의 방어가 무엇을 막는지 분명해진다.
