---
title: "Converting animated WebP to JPG without broken frames"
description: "Each frame holds only what changed. Drawing them in order on one canvas gives back the full picture."
category: java-spring
date: 2026-01-22
origin: ["https://velog.io/@jahappy/%EC%95%A0%EB%8B%88%EB%A9%94%EC%9D%B4%EC%85%98-WebP%EB%A5%BC-JPG%EB%A1%9C-%EB%B3%80%ED%99%98-%EC%8B%9C-%EA%B9%A8%EC%A7%90-%ED%98%84%EC%83%81-%ED%95%B4%EA%B2%B0-Delta-Frame-%ED%95%A9%EC%84%B1"]
---

I was building a feature that turns an animated WebP into a still JPG. Some frames came out black, and others showed only part of the picture.

## The problem

Reading one frame with `reader.read(i)` gave these results.

- Only a fragment of the scene was visible.
- Transparent areas became black or noisy in the JPG.
- Some frames looked as if they overlapped or had broken blocks.

## The cause: delta frames

To save space, an animated WebP does not store the full picture every time.

- **Frame 0** is usually the whole scene.
- **Later frames** may contain only the area that changed.

So frame `i` is often a patch meant to be drawn over the earlier frames. Taken alone, it looks broken, and that is expected.

## The solution: draw the frames in order

Start at frame 0 and draw each frame on the same canvas until you reach the one you want.

```java
// 1. Create a white canvas, because JPG has no transparency
BufferedImage canvas = new BufferedImage(w, h, BufferedImage.TYPE_INT_ARGB);
Graphics2D g = canvas.createGraphics();
g.setColor(Color.WHITE);
g.fillRect(0, 0, w, h);
g.dispose();

// 2. Tell the reader to draw on this canvas
ImageReadParam param = reader.getDefaultReadParam();
param.setDestination(canvas);

// 3. Draw frames 0 to i in order
for (int k = 0; k <= i; k++) {
    reader.read(k, param);
}
```

## Why it works

**`setDestination(canvas)`** makes the reader draw on an image you provide. Without it, each call to `read(i)` creates a new image. With the reader I used, each frame was placed at the correct position on the canvas.

**The white background** handles transparency. JPG cannot store it, so transparent pixels end up with whatever colour the encoder picks. Filling the canvas first gives a clean result.

| | `read(i)` alone | With `setDestination` |
| --- | --- | --- |
| Method | One frame by itself | Frames drawn on one canvas |
| Background | Black or noisy | White |
| Result | Fragment | Complete picture |

An animated WebP is closer to a stack of layers than a list of photos. If a single frame looks wrong, try building it up from the beginning.
