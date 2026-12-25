import { chromium } from 'playwright';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const chromePath = 'C:\\Users\\ansh5\\AppData\\Local\\ms-playwright\\chromium-1260\\chrome-win64\\chrome.exe';

const TARGET = process.env.TARGET_URL ?? 'https://frontend-8i1t4n5zh-anshp2910s-projects.vercel.app';

const browser = await chromium.launch({
  executablePath: chromePath,
  headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox']
});

const page = await browser.newPage();

await page.goto(TARGET, { waitUntil: 'networkidle' });

const widths = [375, 768, 1280];
for (const width of widths) {
  await page.setViewportSize({ width, height: 800 });
  await page.screenshot({ path: path.join(__dirname, `screenshot-${width}px.png`), fullPage: true });
  console.log(`Screenshot taken at ${width}px for ${TARGET}`);
}

await browser.close();
