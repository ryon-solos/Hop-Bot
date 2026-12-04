import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const OUT_DIR = '/tmp/opencode/hop-visual';
const DEBUG_URL = 'http://127.0.0.1:5174/?debug=1';
const PLAIN_URL = 'http://127.0.0.1:5174/';
const MOCK_URL = 'http://127.0.0.1:5174/?mock=1&debug=1&sources=1';

async function waitForVideo(page) {
  await page.waitForFunction(
    () => {
      const video = document.querySelector('video');
      return (
        video instanceof HTMLVideoElement &&
        video.readyState >= 3 &&
        !video.paused &&
        video.videoWidth > 0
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
  await waitForVideo(page);
  await page.waitForTimeout(1000);

  const video = await page.$eval('video', (element) => ({
    width: element.videoWidth,
    height: element.videoHeight,
    duration: Number(element.duration.toFixed(3)),
    paused: element.paused,
    readyState: element.readyState,
  }));

  const initialState = await page.getByTestId('status-label').evaluate((element) => element.textContent?.trim() ?? '');
  await page.screenshot({ path: `${OUT_DIR}/desktop-idle.png` });

  await page.mouse.move(160, 140);
  await page.waitForTimeout(2500);
  const transform = await page.$eval(
    '[data-testid="character"]',
    (element) => getComputedStyle(element).transform,
  );
  const matrix = transform.match(/matrix\(([^)]+)\)/)?.[1].split(',').map(Number) ?? [];
  const offsetX = matrix[4] ?? 0;
  const offsetY = matrix[5] ?? 0;

  await page.getByTestId('state-listening').click();
  await page.waitForTimeout(700);
  const listeningLabel = await page.getByTestId('status-label').evaluate((element) => element.textContent?.trim() ?? '');
  await page.screenshot({ path: `${OUT_DIR}/desktop-listening.png` });

  await page.getByTestId('react-fire').click();
  await page.getByTestId('react-heart').click();
  await page.getByTestId('react-sparkle').click();
  await page.waitForTimeout(550);
  const reactionCount = await page.locator('.reaction').count();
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
  await page.waitForTimeout(900);
  const mockSpeaking = await page
    .getByTestId('status-label')
    .evaluate((element) => element.textContent?.trim() ?? '');
  const mockReactions = await page.locator('.reaction').count();
  const mockSources = await page.getByTestId('source-link').count();
  await page.screenshot({ path: `${OUT_DIR}/desktop-speaking.png` });
  await page.waitForTimeout(1500);
  const mockAfterTurn = await page
    .getByTestId('status-label')
    .evaluate((element) => element.textContent?.trim() ?? '');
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
  await waitForVideo(mobile);
  await mobile.waitForTimeout(700);
  await mobile.screenshot({ path: `${OUT_DIR}/mobile-idle.png` });

  const mobileOverflow = await mobile.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  );

  const summary = {
    video,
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
  if (reactionCount < 3) {
    console.error(`Expected at least 3 reactions, found ${reactionCount}`);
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
