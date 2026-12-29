// Recompress a screenshot from Playwright without changing its size or colours. A flat UI with
// repeated rows often compresses better with the PNG filters off. Keep the original when it wins.
import sharp from "sharp";

/** @param {Buffer} picture  a PNG from Chromium */
export async function screenshotPng(picture) {
    const smaller = await sharp(picture).png({ compressionLevel: 9, adaptiveFiltering: false }).toBuffer();
    return smaller.length < picture.length ? smaller : picture;
}
