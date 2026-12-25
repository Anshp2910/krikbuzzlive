const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const repoRoot = path.resolve(__dirname, '..');
const svgPath = path.resolve(repoRoot, 'frontend/public/icons/icon.svg');
const outDir = path.resolve(repoRoot, 'frontend/public/icons');

async function run() {
  const svgBuffer = fs.readFileSync(svgPath);
  for (const size of [192, 512]) {
    const outPath = path.join(outDir, `icon-${size}.png`);
    await sharp(svgBuffer).resize(size, size, { fit: 'contain', background: { r: 2, g: 6, b: 23, alpha: 1 } }).png().toFile(outPath);
    console.log('wrote', path.relative(repoRoot, outPath));
  }
}
run().catch((e) => {
  console.error(e);
  process.exit(1);
});
