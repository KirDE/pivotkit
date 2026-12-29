// The start page shows a smaller WebP on phones. docs-screenshots.js makes it with each shot.
// To refresh just the previews from the PNGs on disk: node scripts/docs-previews.js
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { isMain } from "./is-main.js";

const assets = fileURLToPath(new URL("../docs/assets/", import.meta.url));

/** The start page's phone preview from a PNG path or its bytes. */
export const phonePreview = (png) => sharp(png).resize(720).webp({ quality: 90, smartSubsample: true });

/** Rebuild the previews of the selected shots, including the Excel picture taken by hand. */
export async function writePreviews(only) {
    await mkdir(`${assets}previews`, { recursive: true });
    for (const shot of ["report", "import-preview", "xlsx-result"]) {
        if (only && !only.includes(shot)) continue;
        for (const theme of ["light", "dark"]) {
            const name = `${shot}-${theme}`;
            await phonePreview(`${assets}screenshots/${name}.png`).toFile(`${assets}previews/${name}.webp`);
        }
    }
}

if (isMain(import.meta.url)) await writePreviews(process.env.SHOTS?.split(","));
