import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';

const base = process.env.BOLO_URL || 'http://localhost:3000';
await mkdir('output/playwright', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1050 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const savedCount = () => page.evaluate(() => JSON.parse(localStorage.getItem('bolo-katha.ledger.v1') || '{"transactions":[]}').transactions.length);
const fill = async text => {
  await page.locator('#transcript').fill(text);
  await page.getByRole('button', { name: 'Review command', exact: true }).click();
};
const check = (name, condition = true) => { assert.ok(condition, name); console.log(`PASS ${name}`); };
try {
  await page.goto(base);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: 'output/playwright/desktop-telugu.png', fullPage: true });
  check('main screen starts in Telugu', await page.locator('html').getAttribute('lang') === 'te');
  await page.setViewportSize({ width: 360, height: 800 });
  check('360px layout has no horizontal overflow', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: 'output/playwright/mobile-telugu.png', fullPage: true });
  const micBox = await page.locator('.mic-button').boundingBox();
  check('microphone target is 88px', micBox.width === 88 && micBox.height === 88);
  await page.getByRole('button', { name: 'Switch language' }).click();
  await fill('Suresh credit 240, 100 cash');
  check('typed input opens review without saving', await savedCount() === 0);
  check('review shows correct new balance', (await page.locator('.new-balance').textContent()).includes('1,140'));
  await page.getByRole('button', { name: 'Confirm & save' }).click();
  check('mixed entry saves once', await savedCount() === 1);
  check('balance updates to 1140', (await page.getByTestId('balance-suresh').textContent()).includes('1,140'));
  await page.getByRole('button', { name: /Undo entry/ }).click();
  check('undo writes reversal', await savedCount() === 2);
  check('undo restores opening balance', (await page.getByTestId('balance-suresh').textContent()).includes('1,000'));
  await fill('Amina paid 300');
  await page.getByRole('button', { name: 'Confirm & save' }).click();
  check('repayment balance is 150', (await page.getByTestId('balance-amina').textContent()).includes('150'));
  await page.reload();
  check('repayment persists across reload', (await page.getByTestId('balance-amina').textContent()).includes('150'));
  await page.getByRole('button', { name: 'Switch language' }).click();
  await fill('Ramesh credit 100');
  check('ambiguous name opens two choices', await page.locator('.choice').count() === 2);
  await page.locator('.choice').filter({ hasText: 'Ramesh Kumar' }).click();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  check('cancellation does not save', await savedCount() === 3);
  await fill('Suresh credit 25001');
  check('invalid amount blocks review', await page.locator('.phase-retry').count() === 1);
  await page.getByRole('button', { name: 'Receipt for Suresh' }).click();
  check('receipt without UPI omits payment link', !(await page.locator('.receipt-preview').textContent()).includes('upi://'));
  const recipientUrl = await page.getByRole('link', { name: 'Review in WhatsApp' }).getAttribute('href');
  check('WhatsApp preparation does not send', recipientUrl.startsWith('https://wa.me/?text=') && await savedCount() === 3);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.locator('#upi').fill('sample-shop@upi');
  await page.getByRole('button', { name: 'Save receipt settings' }).click();
  await page.getByRole('button', { name: 'Receipt for Suresh' }).click();
  check('configured UPI appears in prepared receipt', (await page.locator('.receipt-preview').textContent()).includes('upi://pay?'));
  await page.getByRole('button', { name: 'Silent mode', exact: true }).count();
  await page.locator('.silent-toggle').click();
  check('silent mode exposes pressed state', await page.locator('.silent-toggle').getAttribute('aria-pressed') === 'true');
  await page.getByRole('button', { name: 'Dismiss and cancel pending entry' }).click();
  await page.keyboard.press('Tab');
  check('keyboard focus reaches a control', await page.evaluate(() => ['BUTTON', 'A', 'INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)));
  await page.setViewportSize({ width: 1440, height: 1050 });
  await page.screenshot({ path: 'output/playwright/desktop-english.png', fullPage: true });

  const speechContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await speechContext.addInitScript(() => {
    class FakeSpeech {
      constructor() { window.__speech = this; }
      start() { this.onstart?.(); }
      stop() { this.onend?.(); }
      abort() { this.onend?.(); }
      emit(transcript, confidence) { this.onresult?.({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript, confidence }, length: 1 }] }); }
    }
    window.SpeechRecognition = FakeSpeech;
    window.webkitSpeechRecognition = undefined;
  });
  const speech = await speechContext.newPage();
  speech.on('pageerror', error => errors.push(error.message));
  await speech.goto(base);
  await speech.getByRole('button', { name: 'Switch language' }).click();
  await speech.locator('.mic-button').click();
  check('microphone starts with audio-processing disclosure', await speech.locator('dialog').isVisible());
  await speech.getByRole('button', { name: 'Allow browser speech for this session' }).click();
  const emit = async (raw, confidence) => {
    await speech.locator('.mic-button').click();
    await speech.evaluate(({ raw, confidence }) => window.__speech.emit(raw, confidence), { raw, confidence });
    await speech.waitForTimeout(300);
  };
  await emit('Suresh credit 100', .9);
  check('high confidence opens countdown', (await speech.locator('.review-note').textContent()).includes('Saving in'));
  await speech.getByRole('button', { name: 'Cancel', exact: true }).click();
  await speech.waitForTimeout(4200);
  check('canceled countdown cannot save later', await speech.evaluate(() => !localStorage.getItem('bolo-katha.ledger.v1')));
  await emit('Suresh credit 100', .4);
  check('low-confidence recognition blocks saving', await speech.locator('.phase-retry').count() === 1);
  await emit('Suresh credit 100', 0);
  await speech.waitForTimeout(4200);
  check('missing confidence requires explicit confirmation', await speech.evaluate(() => !localStorage.getItem('bolo-katha.ledger.v1')));
  await speech.getByRole('button', { name: 'Confirm & save' }).click();
  check('explicit save accepts reviewed speech with unavailable confidence', (await speech.getByTestId('balance-suresh').textContent()).includes('1,100'));
  await emit('Suresh credit 100', .9);
  await speech.waitForTimeout(4200);
  check('valid high-confidence command auto-saves after four seconds', (await speech.getByTestId('balance-suresh').textContent()).includes('1,200'));
  await emit('Ramesh credit 100', .9);
  await emit('Ramesh Yadav', .9);
  check('spoken disambiguation retains original transaction', (await speech.locator('.review-name').textContent()).includes('Ramesh Yadav'));
  await speech.getByRole('button', { name: 'Cancel', exact: true }).click();
  await speech.locator('.mic-button').click();
  await speech.evaluate(() => window.__speech.onerror({ error: 'not-allowed' }));
  await speech.getByTestId('flow-card').getByText('Microphone permission denied. Allow it in browser settings, or use the transcript field.', { exact: true }).waitFor({ state: 'visible', timeout: 5000 });
  check('denied microphone offers text fallback', (await speech.getByTestId('flow-card').textContent()).includes('Microphone permission denied'));
  await speechContext.close();

  const noSpeech = await browser.newContext();
  await noSpeech.addInitScript(() => {
    window.SpeechRecognition = undefined;
    window.webkitSpeechRecognition = undefined;
    Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => [], addEventListener() {}, removeEventListener() {}, cancel() {} } });
  });
  const fallback = await noSpeech.newPage();
  await fallback.goto(base);
  check('missing Telugu TTS is stated visibly', (await fallback.locator('.dock-status').textContent()).includes('Telugu voice unavailable'));
  await fallback.locator('.mic-button').click();
  await fallback.locator('.phase-retry').waitFor({ state: 'visible', timeout: 5000 });
  check('missing recognition offers manual fallback', await fallback.locator('.phase-retry').count() === 1);
  await noSpeech.close();
  check('no unhandled browser errors', errors.length === 0);
  console.log('Browser checks complete. Speech boundary simulated; acoustic accuracy is not measured.');
} finally {
  await context.close();
  await browser.close();
}
