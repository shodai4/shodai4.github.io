// スクリーンショット撮影（ローカル配信の画面をPlaywrightで開く）
// 使い方: node scripts/screenshots.mjs http://localhost:8000/
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const BASE = process.argv[2] || 'http://localhost:8000/';
const PIN = process.env.KAKEIBO_PIN;
const OUT = process.env.OUT_DIR || '/workspace/kakeibo/screenshots';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/workspace/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
});

async function shootMobile() {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'ja-JP',
  });
  const page = await context.newPage();
  await page.goto(BASE, { waitUntil: 'networkidle' });

  await page.waitForSelector('#login:not([hidden])', { timeout: 10000 });
  await page.screenshot({ path: `${OUT}/01-login-390.png` });

  await page.fill('#pinInput', PIN);
  await page.click('#loginForm button[type=submit]');
  await page.waitForSelector('#app:not([hidden])', { timeout: 15000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/02-input-390.png` });

  // 入力タブで記録を入れた状態の見た目（金額とメモを入れる）
  await page.fill('#amountInput', '1500');
  await page.fill('#memoInput', 'コーナン');
  await page.click('#signSeg .seg-btn[data-sign="1"]');
  await page.click('#personSeg .seg-btn[data-person="moe"]');
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${OUT}/03-input-filled-390.png` });
  await page.fill('#amountInput', '');
  await page.fill('#memoInput', '');
  await page.click('#signSeg .seg-btn[data-sign="-1"]');
  await page.click('#personSeg .seg-btn[data-person="sho"]');

  await page.click('#tabs .tab[data-tab="list"]');
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/04-list-390.png` });

  await page.click('#tabs .tab[data-tab="fixed"]');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/05-fixed-390.png` });

  await page.click('#tabs .tab[data-tab="list"]');
  await page.click('.entry');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/06-edit-sheet-390.png` });
  await page.click('#editClose');

  // 先月（履歴）
  await Promise.all([
    page.waitForResponse((r) => r.url().includes('/state?ym=2026-11')),
    page.click('#prevMonth'),
  ]);
  await page.waitForFunction(() => document.querySelector('#monthLabel').textContent.includes('11月'), null, { timeout: 10000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/07-history-390.png` });

  // 画面全体の高さも記録
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  console.log('scrollHeight', height);

  const errors = await page.evaluate(() => window.__errors || []);
  console.log('page errors', JSON.stringify(errors));
  await context.close();
}

async function shootDesktop() {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ja-JP' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('#login:not([hidden])', { timeout: 10000 });
  await page.fill('#pinInput', PIN);
  await page.click('#loginForm button[type=submit]');
  await page.waitForSelector('#app:not([hidden])', { timeout: 15000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/08-input-1280.png` });
  await page.click('#tabs .tab[data-tab="list"]');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/09-list-1280.png` });
  await page.click('#tabs .tab[data-tab="fixed"]');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/10-fixed-1280.png` });
  console.log('desktop errors', JSON.stringify(errors));
  await context.close();
}

await shootMobile();
await shootDesktop();
await browser.close();
console.log('done');
