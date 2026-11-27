// Rasterise a teaching-illustration SVG to PNG base64.
// Kept as a standalone CommonJS script because webpack replaces createRequire()
// inside bundled server code, which breaks in-process sharp loading.
const fs = require('fs');
const sharp = require('sharp');

const [svgPath, widthArg, heightArg] = process.argv.slice(2);
if (!svgPath) {
  console.error('usage: node render_illustration.cjs <svg-file> [width] [height]');
  process.exit(2);
}

const width = Number(widthArg) || 1200;
const height = Number(heightArg) || 760;

sharp(fs.readFileSync(svgPath), { density: 160 })
  .resize(width, height, { fit: 'contain', background: '#FFFFFF' })
  .png()
  .toBuffer()
  .then((buffer) => process.stdout.write(buffer.toString('base64')))
  .catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
