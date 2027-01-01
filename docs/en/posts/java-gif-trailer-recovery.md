---
title: "Code buffer limit reached: repairing a broken GIF trailer in Java"
description: "ImageIO could not read GIFs that looked fine in a browser. I added the missing trailer byte and tried again."
category: java-spring
date: 2026-04-15
featured: true
origin: ["https://velog.io/@jahappy/Java-Code-buffer-limit-reached-%EC%97%90%EB%9F%AC-%EA%B9%A8%EC%A7%84-GIF-%ED%8A%B8%EB%A0%88%EC%9D%BC%EB%9F%AC0x3B-%EB%B3%B5%EA%B5%AC%EB%A1%9C-%EB%B0%B0%EC%B9%98-%EB%A1%A4%EB%B0%B1-%EB%B0%A9%EC%A7%80%ED%95%98%EA%B8%B0"]
---

Java's ImageIO follows image specifications more strictly than browsers and many other tools. A batch job that usually works can fail because of a few unusual files.

While sending a large campaign, some images failed to process. This is how I found the cause and handled it.

## The problem

Uploading certain product images failed while we were preparing personalised images. The whole batch did not roll back, but some items failed and the exceptions made the job less reliable.

The log showed this error.

```text
Caused by: javax.imageio.IIOException: Code buffer limit reached,
             no End of Image tag present, possibly data is corrupted.
    at com.sun.imageio.plugins.gif.GIFImageReader.read(GIFImageReader.java:986)
```

The strange part was that the file opened normally in Chrome, Safari, Photoshop and Python's Pillow. Only `ImageIO.read()` in Java threw an exception.

## The cause

The message "no End of Image tag present" was the clue.

A valid GIF ends with the byte `0x3B`, called the trailer. In the failing files that byte was missing, either because some bytes were cut off during upload or because the original file was incomplete.

- **Browsers and graphics tools** draw as much as they can, even from incomplete data.
- **Java ImageIO** checks the format strictly and throws an exception.

Most images were fine. A handful of broken GIFs were enough to cause failures.

## Options I considered

### 1) Use TwelveMonkeys ImageIO

A more tolerant decoder was one option. I held back because the JDK decoder often takes priority for GIF, and changing plugin order could have side effects.

### 2) Let single items fail

One bad image should not affect the whole batch. I changed the job to log a warning and skip the failed item.

### 3) Add the trailer and retry (chosen)

When decoding fails, check whether the GIF trailer is missing, add it, and try again.

### 4) Validate at upload

To stop broken files from getting in, the upload step now runs `ImageIO.read()` right after saving and returns a 400 error if it fails.

## Implementation

I added a helper called `readImageLenient` to the existing download method.

```java
private BufferedImage readImageLenient(byte[] imageBytes) throws IOException {
    try {
        // 1. Try to decode normally
        return ImageIO.read(new ByteArrayInputStream(imageBytes));
    } catch (IIOException e) {
        // 2. Only handle the missing trailer error
        if (e.getMessage() != null && e.getMessage().contains("no End of Image tag present")) {
            // Check the GIF magic number (GIF87a or GIF89a)
            if (isGifFormat(imageBytes)) {
                // Add 0x3B if the last byte is something else
                if (imageBytes[imageBytes.length - 1] != (byte) 0x3B) {
                    byte[] paddedBytes = new byte[imageBytes.length + 1];
                    System.arraycopy(imageBytes, 0, paddedBytes, 0, imageBytes.length);
                    paddedBytes[paddedBytes.length - 1] = (byte) 0x3B;

                    // 3. Try again with the repaired bytes
                    return ImageIO.read(new ByteArrayInputStream(paddedBytes));
                }
            }
        }
        // Cannot repair it, so throw the original exception
        throw e;
    }
}
```

The image is loaded into a byte array before decoding, not read straight from a URL or file stream. That makes it possible to change the bytes and retry after a failure.

JPG, PNG and WebP files go through the same path as before. The repair runs only for this specific GIF problem.

## What I learned

1. **Expect outside data to break the rules.** A file that opens in a browser may still fail on the server.
2. **Keep one failure from spreading.** Batch jobs need sensible transaction boundaries and logs that show which item failed.

The job now tries to repair the file, skips it if that fails, and blocks broken files at upload.
