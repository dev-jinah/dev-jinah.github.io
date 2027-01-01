---
title: "확장자 없는 이미지 URL 처리하기"
description: "URL, Content-Type, 매직 바이트 순서로 이미지 포맷을 판별한 방법."
category: java-spring
date: 2026-01-29
koOnly: true
origin: ["https://velog.io/@jahappy/%ED%99%95%EC%9E%A5%EC%9E%90-%EC%97%86%EB%8A%94-%EC%9D%B4%EB%AF%B8%EC%A7%80-URL-%EC%B2%98%EB%A6%AC%ED%95%98%EA%B8%B0"]
---

### Content-Type + 매직 바이트 기반으로 안전하게 확장자 판별하기 (Java)

외부 이미지를 수집하거나 메시지 발송(알림톡, 개인화 메시지 등)에 활용하다 보면 `.jpg`, `.png` 같은 **확장자가 없는 이미지 URL**을 자주 만나게 됩니다. 브라우저에서는 정상적으로 보이지만 서버·CDN·메시지 플랫폼 환경에서는 **이미지 로딩 실패**로 이어지는 경우가 많습니다.

이번 글에서는 제가 실무에서 적용한 **확장자 없는 이미지 URL 처리 전략과 Java 구현 방식**을 정리해보겠습니다.

## 1. 왜 단순히 `.jpg`를 붙이면 안 될까?

확장자가 없는 이미지 URL에 대해 흔히 떠올리는 방식은 다음과 같습니다.

> “확장자 없으면 그냥 `.jpg` 붙이면 되는 거 아닌가요?”

하지만 이 방식은 다음과 같은 문제를 야기할 수 있습니다.

- 실제 이미지 포맷이 PNG / WebP일 수 있음
- URL 경로가 서버에 존재하지 않아 404 발생
- 메시지 플랫폼에서 MIME 타입 불일치로 이미지 거절
- WebP → JPG 미변환 시 깨짐 또는 미노출

따라서 URL 문자열을 임의로 수정하는 방식은 사용하지 않습니다.

## 2. 실무에서 선택한 처리 전략

확장자 없는 이미지 URL에 대해 다음 **3단계 우선순위 전략**을 적용했습니다.

1. **URL 자체에 확장자가 있는지 먼저 확인**
2. 없으면 **Content-Type 헤더 기반으로 이미지 포맷 판별**
3. 그래도 판단이 불가능하면 **매직 바이트(Magic Byte) 기반 판별**

이 방식은

- 네트워크 비용을 최소화하면서
- 최대한 정확하게 이미지 포맷을 판별할 수 있는 구조입니다.

## 3. URL에서 확장자 추출 (1차 판별)

```java
private String extractExtensionFromUrl(String imageUrl) {
    // 쿼리 스트링 제거
    String urlPath = imageUrl;
    int queryIndex = urlPath.indexOf('?');
    if (queryIndex > 0) {
        urlPath = urlPath.substring(0, queryIndex);
    }

    int lastDotIndex = urlPath.lastIndexOf('.');
    int lastSlashIndex = urlPath.lastIndexOf('/');

    if (lastDotIndex < 0 || lastDotIndex < lastSlashIndex) {
        return null;
    }

    String extension = urlPath.substring(lastDotIndex).toLowerCase();

    if (extension.matches("\\.(jpg|jpeg|png|gif|bmp|webp)")) {
        return extension;
    }

    return null;
}
```

### 포인트

- 쿼리 스트링(`?ver=123`) 제거
- `/` 뒤에 있는 `.`만 확장자로 인정
- 허용된 이미지 확장자만 유효 처리

## 4. Content-Type 기반 확장자 판별 (2차 판별)

URL에 확장자가 없는 경우,  
**HEAD 요청을 통해 Content-Type 헤더만 확인**합니다.

```java
conn.setRequestMethod("HEAD");
```

HEAD 요청이 실패하는 서버도 있기 때문에,  
**GET 요청으로 한 번 더 재시도**하도록 처리했습니다.

```java
private String detectExtensionFromContentType(URL url, String imageUrl) {
    ...
    String contentType = conn.getContentType();
    if (contentType == null || contentType.isEmpty()) {
        return null;
    }

    String extension = mapContentTypeToExtension(contentType);
    return extension;
}
```

### Content-Type → 확장자 매핑

```java
private static final Map<String, String> CONTENT_TYPE_TO_EXTENSION = new HashMap<>();
static {
    CONTENT_TYPE_TO_EXTENSION.put("image/jpeg", ".jpg");
    CONTENT_TYPE_TO_EXTENSION.put("image/jpg", ".jpg");
    CONTENT_TYPE_TO_EXTENSION.put("image/png", ".png");
    CONTENT_TYPE_TO_EXTENSION.put("image/gif", ".gif");
    CONTENT_TYPE_TO_EXTENSION.put("image/bmp", ".bmp");
    CONTENT_TYPE_TO_EXTENSION.put("image/webp", ".webp");
}
```

### 주의점

- `image/jpeg; charset=utf-8` 처럼 파라미터가 붙는 경우가 있어  
    `;` 기준으로 분리 후 비교합니다.

## 5. 매직 바이트 기반 판별 (최후 수단)

Content-Type 헤더가 없거나 신뢰할 수 없는 경우를 대비해  
**파일 헤더 바이트를 직접 읽어 이미지 포맷을 판별**합니다.

```java
byte[] header = new byte[16];
int bytesRead = is.read(header);
```

대부분의 이미지 포맷은 **처음 8~12바이트**에 시그니처가 존재합니다.

### 매직 바이트 판별 로직

```java
// JPEG
FF D8 FF → .jpg

// PNG
89 50 4E 47 → .png

// GIF
47 49 46 38 → .gif

// BMP
42 4D → .bmp

// WebP
52 49 46 46 .... 57 45 42 50 → .webp
```

이 방식은

- Content-Type이 잘못 내려오는 서버
- CDN, 프록시 환경에서도 비교적 안정적으로 동작합니다.

## 6. 전체 흐름 요약

```text
1. URL에서 확장자 추출 시도
2. 실패 시 Content-Type 기반 판별
3. 실패 시 매직 바이트 기반 판별
4. 판별된 확장자로 내부 저장
5. 확장자 포함 URL로 재호스팅 후 사용
```

## 7. 정리

-  URL 문자열에 확장자를 임의로 추가하지 않음
-  Content-Type + 매직 바이트 기반 판별
-  실제 이미지 포맷에 맞는 확장자를 **내부 저장 시 부여**
-  메시지 발송, CDN 연동 환경에서 안정성 확보

## 마무리

확장자 없는 이미지 처리는 한 번 겪어보면 “왜 이렇게까지 해야 했는지” 바로 이해하게 되는 영역입니다.

특히 개인화 메시지, 대량 이미지 발송 환경에서는 이 작은 차이가 **운영 장애를 막는 핵심 로직**이 되기도 합니다. 비슷한 환경을 다루고 계신 분들께 도움이 되길 바랍니다.
