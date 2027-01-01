---
title: "이미지 왜곡 없는 리사이징: Center Crop과 비율 대응"
description: "Graphics2D로 원본 비율을 지키며 가운데를 잘라 목표 크기에 맞추는 유틸리티."
category: java-spring
date: 2026-01-22
koOnly: true
origin: ["https://velog.io/@jahappy/Java-%EC%9D%B4%EB%AF%B8%EC%A7%80-%EC%99%9C%EA%B3%A1-%EC%97%86%EB%8A%94-%EC%A0%95%EA%B5%90%ED%95%9C-%EB%A6%AC%EC%82%AC%EC%9D%B4%EC%A7%95-Center-Crop%EA%B3%BC-%EB%B9%84%EC%9C%A8-%EB%8C%80%EC%9D%91-%EC%A0%84%EB%9E%B5"]
---

웹 서비스의 UI/UX에서 이미지의 일관성은 매우 중요합니다. 제각각인 비율의 원본 이미지를 고정된 레이아웃에 맞추다 보면 이미지가 찌그러지거나(Stretch), 불필요한 여백이 생기는 문제가 발생합니다.

오늘은 Java `Graphics2D`를 활용해 **1:1, 3:4, 5:3, 4:3** 등 다양한 목표 비율에 맞춰 이미지를 중앙 기준 크롭(Center Crop) 하고 고품질로 리사이징하는 `ImageUtil` 구현 사례를 공유합니다.

## 1. 이미지 처리의 문제와 해결 전략

단순히 `targetWidth`와 `targetHeight`로 이미지를 리사이징하면 원본과 대상의 종횡비(Aspect Ratio)가 다를 경우 이미지가 강제로 늘어나 왜곡됩니다. 이를 해결하기 위해 다음 **4단계 알고리즘**을 적용했습니다.

1. 동적 확대(Upscaling): 원본이 목표 크기보다 작다면, 비율을 유지한 채 목표치 이상으로 먼저 확대하여 빈 공간을 방지합니다.
2. 비율 분석: 현재 종횡비와 목표 종횡비를 비교하여 오차 범위를 체크합니다.
3. 중앙 크롭(Center Crop): 비율이 맞지 않는 부분을 이미지 중앙을 기준으로 계산하여 잘라냅니다.
4. 최종 리사이징: 정확한 비율로 계산된 이미지를 고품질 렌더링 옵션으로 리사이즈합니다.

## 2. ImageUtil 전체 소스 코드

여러 곳에서 다시 쓸 수 있도록 유틸리티 클래스로 만들었습니다.

```java
package com.example.image;

import java.awt.*;
import java.awt.image.BufferedImage;

public class ImageUtil {

    /**
     * 원본 이미지를 목표 비율에 맞춰 중앙 크롭 후 리사이징합니다.
     *
     * @param image        원본 BufferedImage
     * @param targetWidth  최종 결과물 너비
     * @param targetHeight 최종 결과물 높이
     * @param targetRatio  목표 종횡비 (예: 1.33 for 4:3)
     * @return 가공된 BufferedImage
     */
    public static BufferedImage adjustImageSize(BufferedImage image, int targetWidth, int targetHeight, double targetRatio) {
        int originalWidth = image.getWidth();
        int originalHeight = image.getHeight();
        double originalRatio = (double) originalWidth / originalHeight;

        // Step 1: 원본이 목표 크기보다 작을 경우 스케일업 처리 (비율 유지)
        if (originalWidth < targetWidth || originalHeight < targetHeight) {
            double scale = Math.max((double) targetWidth / originalWidth, (double) targetHeight / originalHeight);
            
            int scaledWidth = (int) (originalWidth * scale);
            int scaledHeight = (int) (originalHeight * scale);

            image = resizeImage(image, scaledWidth, scaledHeight);
            originalWidth = scaledWidth;
            originalHeight = scaledHeight;
            originalRatio = (double) originalWidth / originalHeight;
        }

        // Step 2: 비율 오차 검증 (오차가 5% 미만이면 크롭 없이 진행)
        double ratioDiff = Math.abs(originalRatio - targetRatio);
        if (ratioDiff / targetRatio < 0.05) {
            return resizeImage(image, targetWidth, targetHeight);
        }

        // Step 3: 비율 불일치 시 Center Crop 수행
        BufferedImage croppedImage;
        if (originalRatio > targetRatio) {
            // Landscape 성향: 가로의 좌우를 잘라냄
            int newWidth = (int) (originalHeight * targetRatio);
            int x = (originalWidth - newWidth) / 2;
            croppedImage = image.getSubimage(x, 0, newWidth, originalHeight);
        } else {
            // Portrait 성향: 세로의 상하를 잘라냄
            int newHeight = (int) (originalWidth / targetRatio);
            int y = (originalHeight - newHeight) / 2;
            croppedImage = image.getSubimage(0, y, originalWidth, newHeight);
        }

        return resizeImage(croppedImage, targetWidth, targetHeight);
    }

    /**
     * Graphics2D를 사용한 고품질 리사이징
     */
    public static BufferedImage resizeImage(BufferedImage image, int targetWidth, int targetHeight) {
        // PNG/WebP 투명도 대응이 필요하면 TYPE_INT_ARGB 사용 권장
        BufferedImage resizedImage = new BufferedImage(targetWidth, targetHeight, BufferedImage.TYPE_INT_RGB);

        Graphics2D g2d = resizedImage.createGraphics();
        
        // 렌더링 힌트를 통한 품질 최적화
        g2d.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
        g2d.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
        g2d.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);

        // 배경 처리 (JPG 변환 시 검은 배경 방지)
        g2d.setColor(Color.WHITE);
        g2d.fillRect(0, 0, targetWidth, targetHeight);
        
        g2d.drawImage(image, 0, 0, targetWidth, targetHeight, null);
        g2d.dispose();

        return resizedImage;
    }
}
```

## 3. 주요 구현 포인트 상세 분석

### ① Center Crop 로직 (`getSubimage`)

`getSubimage(x, y, w, h)` 함수를 호출하기 전, 시작 좌표(`x`, `y`)를 `(전체 크기 - 크롭 크기) / 2`로 계산함으로써 이미지의 가장 중요한 부분인 중앙을 추출합니다. 이 방식은 인물이나 풍경 사진에서 피사체가 중앙에 위치하는 일반적인 경우에 가장 효과적입니다.

### ② 렌더링 힌트 (`RenderingHints`)

Java `Graphics2D`의 기본 설정은 성능 위주이므로 리사이징 시 계단 현상이 발생할 수 있습니다. `VALUE_INTERPOLATION_BILINEAR`와 `VALUE_RENDER_QUALITY`를 설정하여 픽셀을 부드럽게 보간함으로써 화질을 대폭 개선했습니다.

### ③ 확장성 있는 비율 대응

현재 구현된 코드에 적용 가능한 목표 비율 예시입니다:

- 1:1 (1.0): 인스타그램형 정사각형 썸네일
- 4:3 (1.33): 전통적인 사진 갤러리 리스트
- 3:4 (0.75): 모바일 특화형 세로 컨텐츠
- 5:3 (1.66): 와이드형 메인 배너 및 블로그 헤더

## 4. 마치며

이미지 처리는 단순해 보이지만, 비율(Ratio)과 품질(Quality)이라는 두 마리 토끼를 잡기 위해 정교한 계산이 필요합니다. 이번에 구현한 `ImageUtil`이 일관된 디자인 시스템 구축에 고민하는 동료 개발자분들에게 도움이 되길 바랍니다.
