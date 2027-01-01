---
title: "Why some WebP images turned black when converted to JPG"
description: "A WebP file can hold several frames. Reading only the first one leaves parts of the picture empty."
category: java-spring
date: 2026-04-08
origin: ["https://velog.io/@jahappy/WebP-JPG-%EB%B3%80%ED%99%98%ED%96%88%EB%8A%94%EB%8D%B0-%EC%9D%B4%EB%AF%B8%EC%A7%80-%EA%B9%A8%EC%A7%80%EB%8A%94-%EC%9D%B4%EC%9C%A0-%EA%B7%B8%EB%A6%AC%EA%B3%A0-%EB%82%B4%EA%B0%80-%ED%95%B4%EA%B2%B0%ED%95%9C-%EB%B0%A9%EB%B2%95-dekstk91"]
---

Converting WebP images to JPG gave me results I could not explain. Some images were fine, some had a black background, and others were broken around the edges.

I first blamed the JPG settings. The cause was the structure of the WebP files.

## One file, several frames

A WebP file can contain several frames that build up one picture. Imagine it like this.

1. The background
2. A character drawn on top
3. A few small details

Many libraries read only the first frame by default. You get one piece and not the finished picture, so empty areas show up as black.

| WebP type | Result | Why |
| --- | --- | --- |
| Single frame | Fine | Everything is in one image |
| Several frames | Broken | Only the first frame was read |

## The approach

The answer is to combine the frames, which is called coalescing. Doing that for every image would be slow, so I added steps.

1. Read only the first frame.
2. If it passes a check, use it.
3. If it looks broken, combine all the frames.

### Telling a broken image from a dark one

My first rule was "too many black pixels means broken." It flagged photos of the night sky.

The position of the black pixels turned out to matter more than the number. I check whether the black area spreads inwards from the edge of the image. That separates missing data from a picture that is simply dark.

### Combining the frames

1. Create an empty canvas at the original size.
2. Draw each frame on it in order.
3. Encode the result as JPG.

### Cleaning up the edges

Thin black lines sometimes remained around the border. I removed them with a flood fill that starts from the outside and only touches connected black pixels. Dark areas inside the picture stay as they are.

## What I learned

The format was not at fault. I was reading one piece and treating it as the whole image. If you handle product images or files collected from the web, check the number of frames before you blame the library.

I describe the code for combining frames in [this post about animated WebP](./animated-webp-delta-frame).
