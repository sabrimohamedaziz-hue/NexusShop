import sharp from "sharp";

const INPUT = "tools/nexus-logo-source.png";
const TRANSPARENT = "public/brand/nexus-logo-transparent.png";
const DARK = "public/brand/nexus-logo.jpg";
const ICON = "src/app/icon.jpg";
const BACKGROUND = "#101522";

// Crop to the visible artwork so the mark fills its box on every surface.
const { data, info } = await sharp(INPUT).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
let minX = info.width;
let minY = info.height;
let maxX = 0;
let maxY = 0;
for (let y = 0; y < info.height; y++) {
  for (let x = 0; x < info.width; x++) {
    if (data[(y * info.width + x) * 4 + 3] > 24) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }
}
const side = Math.max(maxX - minX + 1, maxY - minY + 1);
const cropSide = Math.min(Math.round(side * 1.12), Math.min(info.width, info.height));
const left = Math.max(0, Math.min(info.width - cropSide, Math.round((minX + maxX) / 2 - cropSide / 2)));
const top = Math.max(0, Math.min(info.height - cropSide, Math.round((minY + maxY) / 2 - cropSide / 2)));

const square = await sharp(INPUT)
  .ensureAlpha()
  .extract({ left, top, width: cropSide, height: cropSide })
  .resize(1024, 1024, { kernel: "lanczos3" })
  .png({ compressionLevel: 9, effort: 10, adaptiveFiltering: true })
  .toBuffer();

await sharp(square).toFile(TRANSPARENT);

const small = await sharp(square)
  .resize(512, 512, { kernel: "lanczos3" })
  .flatten({ background: BACKGROUND })
  .toBuffer();

await sharp(small).jpeg({ quality: 90, mozjpeg: true }).toFile(DARK);
await sharp(small).resize(256, 256, { kernel: "lanczos3" }).jpeg({ quality: 90, mozjpeg: true }).toFile(ICON);

console.log(`logo assets written: ${TRANSPARENT}, ${DARK}, ${ICON}`);
