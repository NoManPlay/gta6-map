import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import type { LandmarksDataset, RealLandmark } from '../src/types/map';

const base = 'http://127.0.0.1:4179/gta6-map/';
const key = 'gta6-leonida-real-v3';
type PendingCopy = { url: string; resolve: () => void; reject: () => void };
type CopyWindow = Window & { pendingCopies: PendingCopy[] };
const defaults = JSON.stringify({ version: 3, locale: 'zh', viewMode: 'night', collectedIds: [], customPins: [] });

function marker(id: string, nameEn: string, nameZh: string, gx: number): RealLandmark {
  return {
    id, rawTitle: nameEn, nameEn, nameZh, isNamed: true, isEnterable: true,
    isUnconfirmed: false, areaEn: 'Test District', areaZh: '测试区', districtEn: '',
    districtZh: '', coords: { gx, gy: 1000 }, category: 'food_nightlife',
    blipType: 'bar', lodPriority: 2, tags: ['enterable'],
  };
}
const fixture: LandmarksDataset = {
  meta: { source: 'Synthetic browser-test fixture', license: 'MIT', totalCount: 2, namedCount: 2,
    enterableCount: 2, generatedAt: '2026-01-01T00:00:00Z' },
  areas: [],
  landmarks: [
    { ...marker('test-east', 'East Cafe', '东咖啡厅', 1200), rawTitle: 'East Cafe?, Test District', isUnconfirmed: true },
    { ...marker('test-west', 'West Cafe', '西咖啡厅', 1300), tags: ['enterable', 'uncomfirmed'], realWorldAddress: 'Synthetic address' },
  ],
};

async function routeFixture(context: BrowserContext, failOnce = false) {
  let attempts = 0;
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== new URL(base).origin || url.pathname.includes('/tiles/')) return route.abort();
    if (url.pathname === '/gta6-map/data/landmarks-cn.json') {
      attempts++;
      return failOnce && attempts === 1
        ? route.fulfill({ status: 503, body: 'Synthetic temporary failure' })
        : route.fulfill({ json: fixture });
    }
    return route.continue();
  });
  return () => attempts;
}

async function seed(context: BrowserContext) {
  await context.addInitScript(({ key, defaults }) => {
    localStorage.setItem(key, defaults);
  }, { key, defaults });
}

async function openEast(page: Page) {
  const opener = page.getByRole('button', { name: 'Open Leonida legend panel' });
  if (await opener.isVisible()) await opener.click();
  await page.getByPlaceholder('Search places, districts or Florida sites (/)').fill('东咖啡厅');
  await page.getByRole('button', { name: /East Cafe/ }).click();
  await expect(page.getByRole('heading', { name: 'East Cafe', exact: true })).toBeVisible();
}

function assertLink(url: string, landmark = 'test-east') {
  const parsed = new URL(url);
  expect(parsed.pathname).toBe('/gta6-map/');
  const fields = new URLSearchParams(parsed.hash.slice(1));
  expect(fields.get('poi')).toBe(landmark);
  expect(fields.get('lang')).toBe('en');
}

for (const method of ['clipboard', 'prompt', 'retry'] as const) {
  test(`search, detail, ${method}, reopen the same landmark`, async ({ page, context, browser }, info) => {
    const attempts = await routeFixture(context, method === 'retry');
    await seed(context);
    await context.addInitScript(deny => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true, value: { writeText: (value: string) => {
          (window as Window & { copiedLink?: string }).copiedLink = value;
          return deny ? Promise.reject(new Error('Synthetic clipboard denial')) : Promise.resolve();
        } },
      });
    }, method === 'prompt');
    await page.goto(base + '?lang=en');
    if (method === 'retry') {
      await page.getByRole('button', { name: 'Retry', exact: true }).click();
    }
    await expect(page.getByText('2 landmarks in this dataset', { exact: true })).toBeVisible();
    expect(attempts()).toBe(method === 'retry' ? 2 : 1);
    await openEast(page);
    let promptValue: string | undefined;
    const dialogs: string[] = [];
    page.on('dialog', async dialog => {
      dialogs.push(dialog.type());
      promptValue = dialog.defaultValue();
      await dialog.dismiss();
    });
    await page.getByRole('button', { name: 'Copy Share Link', exact: true }).click();
    if (method === 'prompt') {
      await expect.poll(() => promptValue).toBeTruthy();
      expect(dialogs).toEqual(['prompt']);
    } else {
      await expect(page.getByRole('button', { name: 'Link Copied', exact: true })).toBeVisible();
      expect(dialogs).toEqual([]);
    }
    const url = method === 'prompt' ? promptValue! : await page.evaluate(() => (window as Window & { copiedLink: string }).copiedLink);
    assertLink(url);
    expect(await page.evaluate(key => localStorage.getItem(key), key)).toBe(defaults);
    const receiver = await browser.newContext({ viewport: info.project.use.viewport, locale: 'zh-CN', hasTouch: true });
    try {
      await routeFixture(receiver);
      await seed(receiver);
      const reopened = await receiver.newPage();
      await reopened.goto(url);
      await expect(reopened.getByRole('heading', { name: 'East Cafe', exact: true })).toBeVisible();
      await expect(reopened.locator('html')).toHaveAttribute('lang', 'en');
      expect(await reopened.evaluate(key => localStorage.getItem(key), key)).toBe(defaults);
    } finally {
      await receiver.close();
    }
  });
}

test('late rejection from a previous landmark does not prompt for it', async ({ page, context }) => {
  await routeFixture(context);
  await seed(context);
  await context.addInitScript(() => {
    const pending: PendingCopy[] = [];
    Object.assign(window, { pendingCopies: pending });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true, value: { writeText: (url: string) => new Promise<void>((resolve, reject) => {
        pending.push({ url, resolve, reject: () => reject(new Error('Synthetic late rejection')) });
      }) },
    });
  });
  const dialogs: string[] = [];
  page.on('dialog', async dialog => {
    dialogs.push(dialog.defaultValue());
    await dialog.dismiss();
  });
  await page.goto(base + '?lang=en');
  await expect(page.getByText('2 landmarks in this dataset', { exact: true })).toBeVisible();
  await openEast(page);
  const copy = page.getByRole('button', { name: 'Copy Share Link', exact: true });
  await copy.click();
  await page.getByRole('button', { name: /West Cafe/ }).click();
  await expect(page.getByRole('heading', { name: 'West Cafe', exact: true })).toBeVisible();
  await copy.click();
  const westLink = await page.evaluate(() => {
    const attempt = (window as unknown as CopyWindow).pendingCopies[1];
    attempt.resolve();
    return attempt.url;
  });
  assertLink(westLink, 'test-west');
  await expect(page.getByRole('button', { name: 'Link Copied', exact: true })).toBeVisible();
  await page.evaluate(async () => {
    (window as unknown as CopyWindow).pendingCopies[0].reject();
    await Promise.resolve();
  });
  await expect(page.getByRole('heading', { name: 'West Cafe', exact: true })).toBeVisible();
  expect(dialogs).toEqual([]);
  await expect(page.getByRole('button', { name: 'Link Copied', exact: true })).toBeVisible();
});

test('a newer copy gets its own confirmation interval', async ({ page, context }) => {
  await routeFixture(context);
  await seed(context);
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true, value: { writeText: () => Promise.resolve() },
    });
  });
  await page.clock.install();
  await page.goto(base + '?lang=en');
  await expect(page.getByText('2 landmarks in this dataset', { exact: true })).toBeVisible();
  await openEast(page);
  await page.getByRole('button', { name: 'Copy Share Link', exact: true }).click();
  const success = page.getByRole('button', { name: 'Link Copied', exact: true });
  await expect(success).toBeVisible();
  await page.clock.fastForward(1000);
  await success.click();
  await expect(success).toBeVisible();
  await page.clock.fastForward(850);
  await expect(success).toBeVisible({ timeout: 500 });
  await page.clock.fastForward(1000);
  await expect(page.getByRole('button', { name: 'Copy Share Link', exact: true })).toBeVisible();
});

test('shows distinct uncertainty labels in both languages', async ({ page, context }) => {
  await routeFixture(context);
  await seed(context);
  for (const locale of ['en', 'zh'] as const) {
    const name = locale === 'en' ? 'In-game name unconfirmed' : '游戏内名称待确认';
    const match = locale === 'en' ? 'Real-world match unconfirmed' : '现实原型待确认';
    await page.goto(base + '#gx=1200&gy=1000&z=6&poi=test-east&lang=' + locale);
    await expect(page.getByRole('heading', { name: locale === 'en' ? 'East Cafe' : '东咖啡厅', exact: true })).toBeVisible();
    await expect(page.getByText(name, { exact: true })).toBeVisible();
    await expect(page.getByText(match, { exact: true })).toHaveCount(0);
    await page.goto(base + '#gx=1300&gy=1000&z=6&poi=test-west&lang=' + locale);
    await expect(page.getByRole('heading', { name: locale === 'en' ? 'West Cafe' : '西咖啡厅', exact: true })).toBeVisible();
    await expect(page.getByText(match, { exact: true })).toBeVisible();
    await expect(page.getByText(name, { exact: true })).toHaveCount(0);
    await expect(page.getByText('uncomfirmed', { exact: true })).toHaveCount(0);
  }
});
