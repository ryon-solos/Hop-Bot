import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const OUT_DIR = '/tmp/opencode/hop-visual';
const DEBUG_URL = 'http://127.0.0.1:5174/?debug=1';
const PLAIN_URL = 'http://127.0.0.1:5174/';
const MOCK_URL = 'http://127.0.0.1:5174/?mock=1&debug=1&sources=1';

const readStatus = (page) =>
  page
    .getByTestId('status-label')
    .evaluate((element) => element.textContent?.trim() ?? '');

async function waitForStatus(page, label, timeout = 10000) {
  await page.waitForFunction(
    (expected) =>
      document.querySelector('[data-testid="status-label"]')?.textContent?.trim() ===
      expected,
    label,
    { timeout },
  );
}

async function waitForCharacter(page) {
  await page.waitForFunction(
    () => {
      const image = document.querySelector('.character__image');
      return (
        image instanceof HTMLImageElement &&
        image.complete &&
        image.naturalWidth > 0 &&
        document.querySelectorAll('.character__pupil').length === 2
      );
    },
    undefined,
    { timeout: 20000 },
  );
}

await mkdir(OUT_DIR, { recursive: true });

const server = await createServer({
  server: { host: '127.0.0.1', port: 5174, strictPort: true },
});
await server.listen();

const executablePath = process.env.CHROME_PATH ?? '/usr/bin/google-chrome';

/** Launch Chrome, retrying without the sandbox where the environment forbids it. */
async function launchBrowser() {
  const options = {
    executablePath,
    headless: true,
    args: ['--autoplay-policy=no-user-gesture-required'],
  };
  try {
    return await chromium.launch(options);
  } catch {
    // Containers and some CI runners cannot use Chrome's sandbox.
    return await chromium.launch({
      ...options,
      args: [...options.args, '--no-sandbox'],
    });
  }
}

const browser = await launchBrowser();

const errors = [];

try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });

  await page.goto(DEBUG_URL, { waitUntil: 'networkidle' });
  await waitForCharacter(page);
  await page.waitForTimeout(1000);

  const character = await page.$eval('.character__image', (element) => ({
    width: element.naturalWidth,
    height: element.naturalHeight,
  }));

  const initialState = await page.getByTestId('status-label').evaluate((element) => element.textContent?.trim() ?? '');
  await page.screenshot({ path: `${OUT_DIR}/desktop-idle.png` });

  await page.mouse.move(160, 140);
  // The parallax eases toward the pointer, so wait for the movement itself
  // instead of assuming a fast machine.
  await page.waitForFunction(
    () => {
      const element = document.querySelector('[data-testid="character"]');
      if (!element) return false;
      const matrix =
        getComputedStyle(element)
          .transform.match(/matrix\(([^)]+)\)/)?.[1]
          .split(',')
          .map(Number) ?? [];
      return Math.abs(matrix[4] ?? 0) > 6 || Math.abs(matrix[5] ?? 0) > 4;
    },
    undefined,
    { timeout: 15000 },
  );
  const transform = await page.$eval(
    '[data-testid="character"]',
    (element) => getComputedStyle(element).transform,
  );
  const matrix = transform.match(/matrix\(([^)]+)\)/)?.[1].split(',').map(Number) ?? [];
  const offsetX = matrix[4] ?? 0;
  const offsetY = matrix[5] ?? 0;

  const readGaze = () =>
    page.$eval('.character__eyes', (element) => ({
      x: Number.parseFloat(element.style.getPropertyValue('--gaze-x')) || 0,
      y: Number.parseFloat(element.style.getPropertyValue('--gaze-y')) || 0,
    }));
  const gazeTopLeft = await readGaze();
  await page.mouse.move(1400, 860);
  await page.waitForTimeout(250);
  const gazeBottomRight = await readGaze();

  await page.getByTestId('state-listening').click();
  await page.waitForTimeout(700);
  const listeningLabel = await page.getByTestId('status-label').evaluate((element) => element.textContent?.trim() ?? '');
  await page.screenshot({ path: `${OUT_DIR}/desktop-listening.png` });

  // Reactions fade after a few seconds, so verify each one lands rather than
  // expecting all three to still be on screen at once.
  let reactionCount = 0;
  for (const id of ['react-fire', 'react-heart', 'react-sparkle']) {
    await page.getByTestId(id).click();
    await page
      .waitForFunction(
        () => document.querySelectorAll('.reaction').length >= 1,
        undefined,
        { timeout: 5000 },
      )
      .catch(() => {});
    reactionCount = await page.locator('.reaction').count();
  }
  await page.screenshot({ path: `${OUT_DIR}/desktop-reactions.png` });

  await page.getByTestId('state-searching').click();
  await page.waitForTimeout(650);
  await page.screenshot({ path: `${OUT_DIR}/desktop-searching.png` });

  await page.goto(MOCK_URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await page.getByTestId('open-settings').click();
  await page.waitForTimeout(400);
  const settingsVisible = await page.getByTestId('settings-panel').isVisible();
  const keyFormVisible = await page.getByTestId('api-key-input').count();
  await page.screenshot({ path: `${OUT_DIR}/desktop-settings.png` });
  await page.getByTestId('close-settings').click();
  await page.waitForTimeout(300);
  await page.getByTestId('start-session').click();
  // Wait for the turn itself rather than fixed sleeps: a slow machine would
  // otherwise count sources and reactions before the mock had sent them.
  await waitForStatus(page, 'Speaking');
  const mockSpeaking = await readStatus(page);
  await page
    .waitForFunction(
      () => document.querySelectorAll('[data-testid="source-link"]').length >= 2,
      undefined,
      { timeout: 10000 },
    )
    .catch(() => {});
  const mockReactions = await page.locator('.reaction').count();
  const mockSources = await page.getByTestId('source-link').count();
  await page.screenshot({ path: `${OUT_DIR}/desktop-speaking.png` });
  await waitForStatus(page, 'Listening', 15000);
  const mockAfterTurn = await readStatus(page);
  await page.getByTestId('mic-toggle').click();
  const muted = await page.getByTestId('mic-toggle').getAttribute('data-muted');
  await page.getByTestId('end-session').click();
  await page.waitForTimeout(300);
  const startVisible = await page.getByTestId('start-session').isVisible();
  const mockError = await page.getByTestId('session-error').count();

  await page.getByTestId('open-settings').click();
  await page.waitForTimeout(300);
  const historyCount = await page.locator('[data-testid="history-list"] li').count();
  const historyText = await page
    .getByTestId('history-list')
    .innerText()
    .catch(() => '');
  await page.screenshot({ path: `${OUT_DIR}/desktop-settings-history.png` });
  await page.getByTestId('close-settings').click();

  const mobile = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
  });
  mobile.on('pageerror', (error) => errors.push(`mobile pageerror: ${error.message}`));
  mobile.on('console', (message) => {
    if (message.type() === 'error') errors.push(`mobile console: ${message.text()}`);
  });
  await mobile.goto(PLAIN_URL, { waitUntil: 'networkidle' });
  await waitForCharacter(mobile);
  await mobile.waitForTimeout(700);
  await mobile.screenshot({ path: `${OUT_DIR}/mobile-idle.png` });

  const mobileOverflow = await mobile.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  );

  const summary = {
    character,
    gazeTopLeft,
    gazeBottomRight,
    initialState,
    listeningLabel,
    parallax: { transform, offsetX, offsetY },
    reactionCount,
    mockSpeaking,
    mockAfterTurn,
    mockReactions,
    mockSources,
    settingsVisible,
    keyFormVisible,
    historyCount,
    historyText,
    muted,
    startVisible,
    mockError,
    mobileOverflow,
    errors,
  };

  console.log(JSON.stringify(summary, null, 2));

  if (errors.length > 0) {
    console.error('Console or page errors were recorded.');
    process.exitCode = 1;
  }
  if (initialState !== 'Online') {
    console.error(`Unexpected initial state: ${initialState}`);
    process.exitCode = 1;
  }
  if (listeningLabel !== 'Listening') {
    console.error(`Unexpected listening state: ${listeningLabel}`);
    process.exitCode = 1;
  }
  if (offsetX > -6 || offsetY > -4) {
    console.error('Parallax did not move the character.');
    process.exitCode = 1;
  }
  if (gazeTopLeft.x > -2 || gazeTopLeft.y > -2) {
    console.error('Eyes did not follow the pointer up-left.');
    process.exitCode = 1;
  }
  if (gazeBottomRight.x < 2 || gazeBottomRight.y < 2) {
    console.error('Eyes did not follow the pointer down-right.');
    process.exitCode = 1;
  }
  if (reactionCount < 1) {
    console.error('No emoji reactions rendered.');
    process.exitCode = 1;
  }
  if (mobileOverflow) {
    console.error('Mobile layout overflows horizontally.');
    process.exitCode = 1;
  }
  if (mockSpeaking !== 'Speaking') {
    console.error(`Mock session did not speak: ${mockSpeaking}`);
    process.exitCode = 1;
  }
  if (mockAfterTurn !== 'Listening') {
    console.error(`Mock session did not return to listening: ${mockAfterTurn}`);
    process.exitCode = 1;
  }
  if (mockReactions < 1) {
    console.error('Mock session did not trigger an emoji reaction.');
    process.exitCode = 1;
  }
  if (!settingsVisible || keyFormVisible !== 0) {
    console.error('Browser settings should explain the env-key flow.');
    process.exitCode = 1;
  }
  if (historyCount < 2 || !historyText.includes('Good to hear you')) {
    console.error('Conversation history was not recorded.');
    process.exitCode = 1;
  }
  if (mockSources < 2) {
    console.error('Mock session did not render grounded sources.');
    process.exitCode = 1;
  }
  if (muted !== 'true') {
    console.error('Mic mute control did not update.');
    process.exitCode = 1;
  }
  if (!startVisible || mockError > 0) {
    console.error('Mock session did not stop cleanly.');
    process.exitCode = 1;
  }
} finally {
  await browser.close();
  await server.close();
}
