---
title: "Code buffer limit reached: 깨진 GIF 트레일러를 복구해 배치 지키기"
description: "브라우저에서는 멀쩡한 GIF를 ImageIO가 읽지 못한 이유와 트레일러를 채워 다시 읽은 방법."
category: java-spring
date: 2026-04-15
featured: true
koOnly: true
origin: ["https://velog.io/@jahappy/Java-Code-buffer-limit-reached-%EC%97%90%EB%9F%AC-%EA%B9%A8%EC%A7%84-GIF-%ED%8A%B8%EB%A0%88%EC%9D%BC%EB%9F%AC0x3B-%EB%B3%B5%EA%B5%AC%EB%A1%9C-%EB%B0%B0%EC%B9%98-%EB%A1%A4%EB%B0%B1-%EB%B0%A9%EC%A7%80%ED%95%98%EA%B8%B0"]
---

Java의 ImageIO는 브라우저나 다른 언어들에 비해 스펙을 엄격하게 해석하는 편이라, 평소에는 잘 동작하던 배치 작업도 소수의 비정상 데이터 때문에 예상치 못하게 실패하는 경우가 있습니다.

최근 대량의 브랜드 캠페인을 발송하는 과정에서, 일부 깨진 이미지로 인해 전체가 아닌 일부 처리만 실패하는 이슈를 겪었고, 이를 해결한 과정을 공유합니다.

## 문제 발생: 4개의 GIF 때문에 롤백되다

개인화 이미지 처리 과정에서 특정 상품 이미지 업로드가 실패하는 문제가 발생했습니다.  
다행히 전체 롤백은 아니었지만, 일부 데이터 처리 실패 및 예외 발생으로 배치 안정성에 영향을 주는 상황이었습니다.

로그를 확인해 보니 아래와 같은 에러가 남아 있었습니다.

```java
Caused by: javax.imageio.IIOException: Code buffer limit reached,
             no End of Image tag present, possibly data is corrupted.
    at com.sun.imageio.plugins.gif.GIFImageReader.read(GIFImageReader.java:986)
```

문제를 일으킨 파일을 Chrome, Safari 같은 브라우저나 Photoshop, Python(Pillow)에서 열면 정상적으로 보인다는 것이었습니다.

오직 Java의 ImageIO.read()에서만 예외가 발생했습니다.

## 원인 분석: 브라우저의 관대함 vs Java의 엄격함

에러 메시지의 no End of Image tag present에서 힌트를 얻을 수 있었습니다.

정상적인 GIF 파일은 끝에 반드시 0x3B (Trailer / End-of-Image) 바이트가 존재해야 합니다.  
하지만 문제 이미지들은 업로드 과정에서 일부 바이트가 잘리거나, 원본 자체가 불완전하여 해당 트레일러가 누락된 상태였습니다.

브라우저 및 그래픽 툴  
→ 불완전한 데이터라도 가능한 범위까지 렌더링 (lenient)  
Java (ImageIO)  
→ 스펙을 엄격하게 검증하고, 조건 미충족 시 예외 발생 (strict)

결과적으로, 대부분은 정상 이미지지만 극소수의 깨진 GIF가 처리 흐름에 예외를 발생시키는 구조였습니다.

## 해결 과정 및 의사결정

여러 대응 방안을 검토했습니다.

### 1) TwelveMonkeys ImageIO 도입

보다 관대한 디코더를 사용하는 방법입니다.  
다만 GIF는 JDK 디코더가 우선 적용되는 경우가 많고, 플러그인 우선순위 이슈 등 사이드 이펙트 가능성 때문에 보류했습니다.

### 2) 단건 실패 허용 (완화 전략)

배치 특성상 일부 이미지 실패 때문에 전체 처리가 영향을 받는 것은 비효율적입니다.  
따라서 실패 건은 WARN 로그로 남기고 개별 스킵 처리하도록 변경했습니다.

### 3) 트레일러 강제 삽입 폴백 (채택)

디코딩 실패 시 GIF 트레일러(0x3B) 누락 여부를 확인하고,  
필요 시 직접 바이트를 보정 후 재시도하는 방식입니다.

### 4) 업로드 단계 검증 (재발 방지)

사후 대응이 아니라, 업로드 시점에 검증하도록 변경했습니다.  
이미지 저장 직후 ImageIO.read() 검증을 수행하고, 실패 시 즉시 400 에러를 반환하도록 처리했습니다.

## 구현: 느슨한 디코딩(Lenient Decoding) 로직

결과적으로 기존 `downloadImage` 메서드에 GIF 매직 넘버를 확인하고 트레일러를 보정하는 `readImageLenient` 헬퍼 로직을 추가했습니다.

```java
// [fix] 개인화 이미지 GIF 트레일러 누락 디코딩 실패 복구
private BufferedImage readImageLenient(byte[] imageBytes) throws IOException {
    try {
        // 1. 정상적인 디코딩 시도
        return ImageIO.read(new ByteArrayInputStream(imageBytes));
    } catch (IIOException e) {
        // "no End of Image tag present" 에러 발생 시 폴백 로직 실행
        if (e.getMessage() != null && e.getMessage().contains("no End of Image tag present")) {
            // GIF 매직 넘버(GIF87a or GIF89a) 확인
            if (isGifFormat(imageBytes)) {
                // 마지막 바이트가 0x3B가 아니라면 강제로 추가
                if (imageBytes[imageBytes.length - 1] != (byte) 0x3B) {
                    byte[] paddedBytes = new byte[imageBytes.length + 1];
                    System.arraycopy(imageBytes, 0, paddedBytes, 0, imageBytes.length);
                    paddedBytes[paddedBytes.length - 1] = (byte) 0x3B;
                    
                    // 보정된 바이트 배열로 재시도
                    return ImageIO.read(new ByteArrayInputStream(paddedBytes));
                }
            }
        }
        // 복구 불가 시 기존 예외 던지기
        throw e;
    }
}
```

>  핵심 포인트: 스트림(URL/File)을 직접 읽지 않고, 바이트 배열로 먼저 메모리에 적재(선 적재)한 뒤 디코딩하도록 통일했습니다. 이렇게 하면 읽기 실패 시 바이트 조작을 통한 재시도가 용이해집니다.

JPG, PNG, WebP 등 다른 포맷은 기존 동작을 그대로 유지하며, 명확히 GIF 트레일러 이슈일 때만 개입하도록 안전하게 설계했습니다.

## 결론 및 회고

이번 트러블슈팅을 통해 두 가지 중요한 레슨을 얻었습니다.

1. 외부 의존성 데이터에 대한 방어적 프로그래밍: 외부에서 유입되는 파일은 언제든 규격 외의 데이터일 수 있습니다. 특히 관대한 클라이언트(브라우저)와 엄격한 백엔드(Java) 사이의 괴리를 항상 염두에 두어야 합니다.
2. 배치 프로세스의 고립성 확보: 부분의 실패가 전체의 실패로 번지지 않도록(Cascading Failure 방지), 적절한 단위의 트랜잭션 관리와 구조화된 에러 로깅의 중요성을 다시 한번 체감했습니다.

단순히 라이브러리 에러를 우회하는 것을 넘어, 데이터 복구 시도 -> 스킵 처리 -> 업로드 원천 차단이라는 다각도의 대응을 통해 시스템의 안정성을 한 층 끌어올릴 수 있었습니다.
