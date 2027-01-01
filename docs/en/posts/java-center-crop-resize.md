---
title: "Resizing images in Java without stretching them"
description: "A small Graphics2D utility that crops from the centre and keeps the original proportions."
category: java-spring
date: 2026-01-22
origin: ["https://velog.io/@jahappy/Java-%EC%9D%B4%EB%AF%B8%EC%A7%80-%EC%99%9C%EA%B3%A1-%EC%97%86%EB%8A%94-%EC%A0%95%EA%B5%90%ED%95%9C-%EB%A6%AC%EC%82%AC%EC%9D%B4%EC%A7%95-Center-Crop%EA%B3%BC-%EB%B9%84%EC%9C%A8-%EB%8C%80%EC%9D%91-%EC%A0%84%EB%9E%B5"]
---

Product images come in every shape. Force them into a fixed layout and they get stretched, or leave empty space around them.

This post shares a Java utility that crops an image from the centre and resizes it to ratios such as 1:1, 3:4, 5:3 or 4:3.

## The idea

Resizing straight to a target width and height distorts an image when the ratios differ. So the utility works in four steps.

1. **Scale up** if the original is smaller than the target, keeping its ratio.
2. **Compare the ratios** of the original and the target.
3. **Crop from the centre** to remove the part that does not fit.
4. **Resize** to the exact target size.

## The code

```java
package com.example.image;

import java.awt.*;
import java.awt.image.BufferedImage;

public class ImageUtil {

    /**
     * Crops the image from the centre to match the target ratio, then resizes it.
     *
     * @param targetRatio width divided by height, for example 1.33 for 4:3
     */
    public static BufferedImage adjustImageSize(BufferedImage image, int targetWidth, int targetHeight, double targetRatio) {
        int originalWidth = image.getWidth();
        int originalHeight = image.getHeight();
        double originalRatio = (double) originalWidth / originalHeight;

        // Step 1: scale up if the image is smaller than the target
        if (originalWidth < targetWidth || originalHeight < targetHeight) {
            double scale = Math.max((double) targetWidth / originalWidth, (double) targetHeight / originalHeight);

            int scaledWidth = (int) (originalWidth * scale);
            int scaledHeight = (int) (originalHeight * scale);

            image = resizeImage(image, scaledWidth, scaledHeight);
            originalWidth = scaledWidth;
            originalHeight = scaledHeight;
            originalRatio = (double) originalWidth / originalHeight;
        }

        // Step 2: skip the crop if the ratios differ by less than 5%
        double ratioDiff = Math.abs(originalRatio - targetRatio);
        if (ratioDiff / targetRatio < 0.05) {
            return resizeImage(image, targetWidth, targetHeight);
        }

        // Step 3: crop from the centre
        BufferedImage croppedImage;
        if (originalRatio > targetRatio) {
            // Too wide: cut the left and right
            int newWidth = (int) (originalHeight * targetRatio);
            int x = (originalWidth - newWidth) / 2;
            croppedImage = image.getSubimage(x, 0, newWidth, originalHeight);
        } else {
            // Too tall: cut the top and bottom
            int newHeight = (int) (originalWidth / targetRatio);
            int y = (originalHeight - newHeight) / 2;
            croppedImage = image.getSubimage(0, y, originalWidth, newHeight);
        }

        // Step 4: resize to the target
        return resizeImage(croppedImage, targetWidth, targetHeight);
    }

    public static BufferedImage resizeImage(BufferedImage image, int targetWidth, int targetHeight) {
        // Use TYPE_INT_ARGB if you need to keep transparency
        BufferedImage resizedImage = new BufferedImage(targetWidth, targetHeight, BufferedImage.TYPE_INT_RGB);

        Graphics2D g2d = resizedImage.createGraphics();

        g2d.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
        g2d.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
        g2d.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);

        // Fill with white so transparent areas do not turn black
        g2d.setColor(Color.WHITE);
        g2d.fillRect(0, 0, targetWidth, targetHeight);

        g2d.drawImage(image, 0, 0, targetWidth, targetHeight, null);
        g2d.dispose();

        return resizedImage;
    }
}
```

## Notes on the code

**Cropping from the centre.** The start position is `(full size - crop size) / 2`. This suits most photos, where the subject is near the middle. It can cut off a face near the top of a tall picture.

**Rendering hints.** The default settings favour speed and can leave jagged edges. Bilinear interpolation and `VALUE_RENDER_QUALITY` give a smoother result.

**Common ratios.**

| Ratio | Value | Typical use |
| --- | --- | --- |
| 1:1 | 1.0 | Square thumbnails |
| 4:3 | 1.33 | Photo lists |
| 3:4 | 0.75 | Portrait images on mobile |
| 5:3 | 1.66 | Wide banners |
