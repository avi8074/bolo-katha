import { chromium } from 'playwright';
import { mkdir, rename, writeFile } from 'node:fs/promises';

const base = process.env.BOLO_URL || 'http://localhost:3000';
await mkdir('output/demo', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, recordVideo: { dir: 'output/demo', size: { width: 1280, height: 900 } } });
const page = await context.newPage();
const markers = [];
let started = Date.now();
async function caption(title, body, duration = 5500) {
  markers.push({ seconds: Math.round((Date.now() - started) / 1000), title, body });
  await page.evaluate(({ title, body }) => {
    let panel = document.getElementById('demo-caption');
    if (!panel) {
      panel = document.createElement('div'); panel.id = 'demo-caption';
      panel.style.cssText = 'position:fixed;bottom:0;left:0;right:0;z-index:10000;background:#163e32;color:#fff9e9;padding:16px 35px;height:88px;font-family:Arial,sans-serif;box-shadow:0 -2px 20px #1232';
      document.body.appendChild(panel);
      const style = document.createElement('style');
      style.textContent = '.voice-dock{bottom:88px}.workspace{padding-bottom:270px}';
      document.head.appendChild(style);
    }
    panel.replaceChildren();
    const heading = document.createElement('strong'); heading.textContent = title;
    heading.style.cssText = 'display:block;font-size:19px;margin-bottom:8px;color:#efd5a4';
    const explanation = document.createElement('div'); explanation.textContent = body;
    explanation.style.cssText = 'font-size:15px;line-height:1.4';
    panel.append(heading, explanation);
  }, { title, body });
  await page.waitForTimeout(duration);
  console.log(`Demo ${Math.round((Date.now() - started) / 1000)}s: ${title}`);
}
try {
  await page.goto(base);
  await page.evaluate(() => document.fonts.ready);
  started = Date.now();
  await caption('Bolo Katha | A Telugu-first voice ledger', 'Working hackathon prototype. Six synthetic accounts. This recording demonstrates labeled sample input, not live speech accuracy.', 9000);
  await page.locator('.mic-button').click();
  await caption('Live speech has a clear privacy boundary', 'The browser may process audio remotely. Telugu recognition and readback depend on the device. No API key is needed to start.', 8000);
  await page.getByRole('button', { name: 'Use text instead' }).click();
  await page.locator('.sample-button').nth(0).click();
  await caption('Purchase 260 - correction to 240 - cash 100', 'The same local parser handles Telugu transcripts, typed commands and samples. The review separates purchase from payment.', 9000);
  await caption('Opening 1,000 + purchase 240 - cash 100 = balance 1,140', 'Sample input requires explicit confirmation. The customer and all money fields are visible before saving.', 7000);
  await page.locator('.button-row .primary').click();
  await caption('The ledger records the entry', 'Balances persist in this browser. A short undo window allows a correction without deleting financial history.', 5000);
  await page.locator('.result-message .text-button').filter({ hasText: 'వెనక్కి' }).click();
  await caption('Undo restores the original balance', 'The journal now includes a reversal. Suresh is back to 1,000 outstanding.', 5000);
  await page.locator('.sample-button').nth(1).click();
  await caption('Partial payment: Amina pays 300', 'Her outstanding balance falls from 450 to 150. A payment reduces the account balance.', 7000);
  await page.locator('.button-row .primary').click();
  await caption('Payment saved: 150 outstanding', 'The customer card and daily cash total update from the recorded transaction.', 5000);
  await page.locator('.sample-button').nth(2).click();
  await caption('Two customers named Ramesh? Ask first.', 'The app blocks a guess. Select Kumar or Yadav; live voice can also provide the full name.', 7000);
  await page.locator('.choice').nth(1).click();
  await caption('The chosen customer still gets a review', 'A unique name alone does not skip amount validation. Cancel leaves every account unchanged.', 5000);
  await page.locator('.button-row .secondary').click();
  await page.locator('.sample-button').nth(3).click();
  await caption('A balance query changes nothing', 'Ask Suresh how much is outstanding. The matching account is highlighted without recording a purchase.', 6000);
  await page.getByRole('button', { name: 'Receipt for Suresh' }).click();
  await caption('Prepare a WhatsApp statement', 'Review history and outstanding balance. A configured merchant UPI ID adds a payment link; sending remains a merchant action.', 8000);
  await page.locator('.silent-toggle').click();
  await caption('Silent mode protects counter-level privacy', 'Visual confirmation stays available when balances should not be spoken aloud, or a Telugu voice is missing.', 6000);
  await page.getByRole('button', { name: 'Switch language' }).click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await caption('One local ledger. No paid model calls.', 'React + TypeScript. No account, environment file or secret required. Docker Compose exposes the app on port 3000.', 8000);
  await caption('Next: five nearby Telugu-speaking shops', 'Measure real transcription, transaction accuracy and retained use before a wider pilot. No live shop results or paid users are claimed.', 8000);
  await page.screenshot({ path: 'output/demo/demo-final-frame.png' });
} finally {
  const video = page.video();
  await context.close();
  const filename = await video.path();
  await rename(filename, 'output/demo/bolo-katha-demo.webm');
  await writeFile('output/demo/chapters.json', JSON.stringify(markers, null, 2));
  await browser.close();
}
console.log('Saved output/demo/bolo-katha-demo.webm (captioned actual-app recording; sample input).');
