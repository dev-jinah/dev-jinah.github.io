---
title: "애니메이션 WebP를 JPG로 변환할 때 깨짐 해결 (Delta Frame 합성)"
description: "변경된 부분만 담긴 프레임을 캔버스에 차례로 쌓아 온전한 장면을 만들었다."
category: java-spring
date: 2026-01-22
koOnly: true
origin: ["https://velog.io/@jahappy/%EC%95%A0%EB%8B%88%EB%A9%94%EC%9D%B4%EC%85%98-WebP%EB%A5%BC-JPG%EB%A1%9C-%EB%B3%80%ED%99%98-%EC%8B%9C-%EA%B9%A8%EC%A7%90-%ED%98%84%EC%83%81-%ED%95%B4%EA%B2%B0-Delta-Frame-%ED%95%A9%EC%84%B1"]
---

최근 프로젝트에서 애니메이션 WebP 파일을 정적 이미지인 JPG로 변환하는 기능을 구현했습니다. 하지만 특정 프레임에서 이미지가 검게 나오거나 일부분만 렌더링되는 '깨짐 현상'이 발생했고, 이를 해결한 과정을 공유하고자 합니다.

## 1. 문제 현상

애니메이션 WebP의 특정 프레임을 `reader.read(i)`로 추출했을 때 다음과 같은 문제가 발생했습니다.

- 불완전한 프레임: 전체 장면이 아니라 이미지의 일부 조각만 보임.
- 배경색 깨짐: 투명(Alpha) 배경이 JPG로 변환되면서 검정색이나 노이즈로 채워짐.
- 잔상 현상: 프레임이 겹치거나 블록이 깨진 것처럼 표현됨.

## 2. 근본 원인: WebP의 Delta 프레임 구조

애니메이션 WebP는 용량 효율을 위해 Delta Encoding(차분 인코딩) 방식을 사용합니다.

- Frame 0: 기준이 되는 전체 장면(Full Image) 저장.
- Frame 1~N: 이전 프레임 대비 "변경된 부분(Patch)"만 저장.

즉, `i`번째 프레임 데이터는 그 자체로 완성된 이미지가 아니라, 앞선 이미지 위에 덧붙여야 하는 **수정 패치 데이터**에 가깝습니다. 단순히 해당 프레임만 단독 추출하면 깨진 것처럼 보이는 것이 당연한 결과였습니다.

## 3. 해결 전략: 캔버스 누적 합성 (Coalescing)

문제를 해결하려면 0번 프레임부터 목표 프레임까지 순차적으로 덧그려가며 "완성된 장면"을 만들어야 합니다. Java의 `setDestination` 전략을 사용했습니다.

### 핵심 해결 코드

```java
// 1. 흰색 배경의 캔버스 생성 (JPG의 투명도 미지원 대응)
BufferedImage canvas = new BufferedImage(w, h, BufferedImage.TYPE_INT_ARGB);
Graphics2D g = canvas.createGraphics();
g.setColor(Color.WHITE); 
g.fillRect(0, 0, w, h); // 투명 영역을 흰색으로 미리 채움
g.dispose();

// 2. ImageReadParam 설정을 통한 누적 렌더링 설정
ImageReadParam param = reader.getDefaultReadParam();
param.setDestination(canvas); // 새로운 이미지를 생성하지 말고, 기존 캔버스에 렌더링 지시

// 3. 0번부터 i번까지 순차적으로 캔버스에 합성
for (int k = 0; k <= i; k++) {
    reader.read(k, param); // 캔버스 위에 차분 데이터를 계속 덧그림 (Coalesce)
}
```

## 4. 왜 이 방식이 정답인가?

### ① `setDestination(canvas)`의 역할

일반적인 `read(i)`는 호출할 때마다 새로운 객체를 생성하지만, `setDestination`은 **사용자가 지정한 대상(Canvas)에 직접 결과물을 렌더링**합니다. WebP 디코더는 이 과정에서 프레임의 오프셋(Offset)과 블렌딩 규칙을 적용해 캔버스 위에 올바른 위치에 데이터를 합성합니다.

### ② 투명도(Alpha) 이슈 해결

JPG는 투명 채널을 지원하지 않아 투명 배경이 멋대로 처리되곤 합니다. 처음부터 캔버스를 **흰색**으로 채워두면, WebP의 투명한 차분 데이터가 흰색 배경 위로 자연스럽게 합성되어 깨끗한 JPG 결과물을 얻을 수 있습니다.

## 5. 요약 및 시각적 비교

| 구분 | 기존 방식 (`read(i)`) | 개선 방식 (`setDestination`) |
| --- | --- | --- |
| **원리** | 프레임 단독 추출 | 캔버스 위에 누적 합성 |
| **배경** | 투명 (JPG 변환 시 검정색 노이즈) | 흰색 배경 고정 |
| **데이터** | Delta(차분) 조각 | 완성된 전체 이미지 |
| **결과** | **이미지 깨짐 및 불완전** | **정상 렌더링 완료** |

### 마치며

애니메이션 WebP는 단순한 이미지 나열이 아니라 복합적인 레이어 합성의 결과물입니다. 이를 다룰 때는 항상 '누적 합성(Coalescing)' 과정을 염두에 두어야 한다는 점을 다시 한번 배웠습니다.

비슷한 문제를 겪는 분들에게 도움이 되길 바랍니다!
