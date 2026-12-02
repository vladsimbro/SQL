import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const url = process.argv[2] || process.env.PAGES_URL || 'http://127.0.0.1:8781/';
const browser = await chromium.launch({
  headless: true,
  ...(process.env.PRAKTIKUM_BROWSER_PATH ? { executablePath: process.env.PRAKTIKUM_BROWSER_PATH } : {})
});
const page = await browser.newPage({ viewport: { width: 1440, height: 980 } });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const visible = (text, host = page) => host.getByText(text, { exact: true }).waitFor({ state: 'visible', timeout: 25000 });
const sql = page.getByRole('textbox', { name: 'SQL-запрос' });
const editor = page.locator('.query-output');

try {
  await page.goto(url);
  await page.getByRole('heading', { name: 'SQL и Metabase с нуля' }).waitFor();
  await page.getByRole('link', { name: 'Начать обучение' }).click();
  await page.getByRole('heading', { name: 'Как устроены данные' }).waitFor();
  await page.getByRole('button', { name: 'Выполнить SQL' }).click();
  await visible('Результат запроса', editor);
  assert.equal(await editor.locator('tbody tr').count(), 3);
  await page.getByRole('button', { name: 'Отметить как прочитанный' }).click();
  await page.getByRole('button', { name: 'Урок прочитан' }).waitFor();
  await page.reload();
  await page.getByRole('button', { name: 'Урок прочитан' }).waitFor();

  await page.getByRole('button', { name: 'Поиск по курсу' }).click();
  await page.locator('#global-search').fill('ранги');
  await page.getByRole('link', { name: /Ранги и топ внутри каждой группы/ }).click();
  await page.getByRole('heading', { name: 'Ранги и топ внутри каждой группы' }).waitFor();

  await page.goto(new URL('#task/w-largest', url).href);
  await sql.fill("WITH ranked AS (SELECT store_id,order_id,total_amount,ROW_NUMBER() OVER(PARTITION BY store_id ORDER BY total_amount DESC,order_id) AS place FROM orders WHERE status='delivered') SELECT store_id,order_id,total_amount FROM ranked WHERE place=1 ORDER BY store_id,order_id");
  await sql.press('Control+Enter');
  await visible('Результат отличается', editor);
  assert.ok((await editor.innerText()).includes('На исходных данных верно'));
  const corrected = "WITH ranked AS (SELECT store_id,order_id,total_amount,RANK() OVER(PARTITION BY store_id ORDER BY total_amount DESC) AS place FROM orders WHERE status='delivered') SELECT store_id,order_id,total_amount FROM ranked WHERE place=1 ORDER BY store_id,order_id";
  await sql.fill(corrected);
  await page.getByRole('button', { name: 'Проверить решение' }).click();
  await visible('Задание зачтено', editor);
  await page.reload();
  assert.equal(await sql.inputValue(), corrected);
  await visible('Задание зачтено', page.locator('.passed-note'));

  await page.goto(new URL('#task/c1-orders', url).href);
  await visible('Разбор откроется после зачёта.');
  await sql.fill("SELECT order_id, status, total_amount FROM orders WHERE status IN ('shipped','delivered') AND total_amount>=1500 ORDER BY total_amount DESC, order_id");
  await sql.press('Control+Enter');
  await visible('Задание зачтено', editor);
  await visible('Разбор решения');

  await page.goto(new URL('#lesson/metabase-install', url).href);
  const href = await page.getByRole('link', { name: 'warehouse.sql' }).getAttribute('href');
  const warehouse = await page.request.get(new URL(href, url).href);
  assert.equal(warehouse.status(), 200);
  assert.match(await warehouse.text(), /CREATE ROLE analyst_reader/);
  await page.locator('[data-check-item]').first().check();
  await page.reload();
  assert.ok(await page.locator('[data-check-item]').first().isChecked());

  await page.goto(new URL('#project/metabase-sales', url).href);
  await page.locator('#project-note').fill('Сверка по марту и каналу web.');
  const projectDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Скачать материалы проекта' }).click();
  assert.equal((await projectDownload).suggestedFilename(), 'metabase-sales.md');

  await page.setViewportSize({ width: 375, height: 812 });
  for (const hash of ['#home', '#lesson/metabase-install', '#task/c6-revenue', '#reference', '#progress']) {
    await page.goto(new URL(hash, url).href);
    await page.locator('main h1').waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Horizontal overflow on ' + hash);
  }
  await page.getByRole('button', { name: 'Открыть меню' }).click();
  await page.getByRole('link', { name: 'Задачник' }).click();
  await page.getByRole('heading', { name: 'Задачник SQL' }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Открыть меню' }).getAttribute('aria-expanded'), 'false');
  assert.deepEqual(errors, []);
  console.log('PASS: navigation, SQL engine, alternate fixture, progress, Metabase downloads, exports and responsive layouts');
} catch (error) {
  await page.screenshot({ path: process.env.PRAKTIKUM_FAILURE_SCREENSHOT || 'browser-smoke-failure.png', fullPage: true }).catch(() => {});
  throw error;
} finally {
  await browser.close();
}
