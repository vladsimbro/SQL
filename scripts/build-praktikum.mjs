import { cp, mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { seedSQL } from '../curriculum.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const out = resolve(root, 'dist');
const require = createRequire(import.meta.url);
const pglite = process.env.PRAKTIKUM_PGLITE_PACKAGE || resolve(require.resolve('@electric-sql/pglite'), '..', '..');
await mkdir(resolve(out, 'data'), { recursive: true });
await cp(resolve(root, 'site'), out, { recursive: true });
for (const name of ['curriculum', 'lesson-insights', 'lesson-workshops', 'progress-utils', 'backup-utils', 'sandbox-tasks', 'sql-utils', 'projects', 'checkpoints']) {
  await cp(resolve(root, name + '.js'), resolve(out, 'data', name + '.js'));
}
await cp(resolve(pglite, 'dist'), resolve(out, 'vendor'), {
  recursive: true,
  filter: path => !/\.(?:map|cjs|ts|cts|tgz)$/.test(path),
});
await cp(resolve(pglite, 'LICENSE'), resolve(out, 'vendor', 'LICENSE'));
await writeFile(resolve(out, 'lab', 'warehouse.sql'), seedSQL + `
CREATE ROLE analyst_reader LOGIN PASSWORD 'praktikum_reader_local';
GRANT CONNECT ON DATABASE warehouse TO analyst_reader;
GRANT USAGE ON SCHEMA public TO analyst_reader;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO analyst_reader;
`);
console.log('Готово: dist/ (сайт, движок PostgreSQL и файлы стенда Metabase)');
