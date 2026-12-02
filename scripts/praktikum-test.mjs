import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '../dist/vendor/index.js';
import { allTasks, byTask, cases, checkpoints, courseLessons, libraryLessons, route, seedSQL } from '../dist/catalog.js';
import { variation } from '../dist/fixture.js';
import { compare, gradeRead, oneStatement, readonly, readKeyword } from '../dist/grader.js';

assert.equal(byTask.size, allTasks.length, 'Task IDs must be unique');
assert.equal(new Set(courseLessons.map(item => item.id)).size, courseLessons.length, 'Lesson IDs must be unique');
assert.equal(route.length, 8);
assert.equal(libraryLessons.length, 173);
assert.ok(cases.every(project => project.deliverables.length >= 3 && project.tasks.length >= 4));
assert.ok(checkpoints.every(check => check.tasks.length >= 3 && route.some(unit => unit.id === check.after)));
assert.ok(courseLessons.every(lesson => lesson.sections.length >= 3 && (lesson.example || lesson.handsOn)));
assert.ok(courseLessons.every(lesson => lesson.handsOn || allTasks.some(task => task.lesson === lesson.id)));
assert.equal(readKeyword('WITH rejected AS (DELETE FROM orders RETURNING *) SELECT * FROM rejected'), '');
assert.throws(() => oneStatement('SELECT 1; SELECT 2;'), /один/);
assert.equal(oneStatement("SELECT ';'; -- comment with ;"), "SELECT ';'");
const warehouse = await readFile(new URL('../dist/lab/warehouse.sql', import.meta.url), 'utf8');
assert.ok(warehouse.startsWith(seedSQL), 'Metabase must start from the same data');
assert.ok(warehouse.includes('GRANT SELECT ON ALL TABLES IN SCHEMA public TO analyst_reader'));
const compose = await readFile(new URL('../dist/lab/compose.yaml', import.meta.url), 'utf8');
assert.ok(compose.includes('127.0.0.1:3000:3000') && compose.includes('MB_DB_HOST: app-db'));
assert.ok(!/warehouse:\r?\n(.|\r|\n)*?ports:.*5432/.test(compose), 'Warehouse is connected via the internal network');

const db = await PGlite.create();
const alternative = await PGlite.create();
let executable = 0;
let altered = 0;
try {
  await db.exec(seedSQL);
  await alternative.exec(seedSQL + variation);
  const initial = await readonly(db, 'SELECT count(*) FROM orders');
  assert.equal(Number(initial.rows[0][0]), 12);
  await assert.rejects(() => readonly(db, 'SELECT * INTO broken FROM orders'), /read-only/);
  assert.equal(Number((await readonly(db, 'SELECT count(*) FROM orders')).rows[0][0]), 12);
  for (const lesson of courseLessons.filter(item => item.example)) {
    await readonly(db, oneStatement(lesson.example)).catch(error => { throw new Error(lesson.id + ': ' + error.message); });
  }
  for (const task of allTasks.filter(item => ['select', 'explain'].includes(item.mode))) {
    const sql = oneStatement(task.solution);
    try {
      const expected = await readonly(db, sql);
      const outcome = await gradeRead(db, sql, task, expected);
      assert.equal(outcome.feedback, '');
      executable += 1;
      if (task.variant) {
        const updated = await readonly(alternative, sql);
        assert.equal((await gradeRead(alternative, sql, task, updated)).feedback, '');
        if (compare(updated, expected, task)) altered += 1;
      }
    } catch (error) {
      throw new Error(task.id + ': ' + error.message, { cause: error });
    }
  }
  assert.ok(altered >= 34, 'Alternate fixture must exercise the intermediate and advanced tasks');
  const rank = byTask.get('w-largest');
  const wrongTop = rank.solution.replace('RANK()', 'ROW_NUMBER()').replace('ORDER BY total_amount DESC)', 'ORDER BY total_amount DESC, order_id)');
  assert.equal((await gradeRead(db, wrongTop, rank)).feedback, '');
  assert.notEqual((await gradeRead(alternative, wrongTop, rank)).feedback, '');
  const funnel = byTask.get('c6-funnel');
  const wrongFunnel = "SELECT COUNT(DISTINCT session_id) FILTER(WHERE event_type='page_view'), COUNT(DISTINCT session_id) FILTER(WHERE event_type='add_to_cart'), COUNT(DISTINCT session_id) FILTER(WHERE event_type='purchase') FROM product_events";
  assert.equal((await gradeRead(db, wrongFunnel, funnel)).feedback, '');
  assert.notEqual((await gradeRead(alternative, wrongFunnel, funnel)).feedback, '');
  const match = byTask.get('mb-filter-case');
  const before = (await readonly(db, match.solution)).rows[0].map(Number);
  const after = (await readonly(alternative, match.solution)).rows[0].map(Number);
  assert.deepEqual(after, [before[0]+4, before[1]+11500], 'March/web includes boundary purchases and excludes shipped/April orders');
  const equivalent = "SELECT order_id AS id, status AS state, total_amount AS amount FROM orders WHERE (status='delivered' OR status='shipped') AND total_amount>=1500 ORDER BY 3 DESC,1";
  assert.equal((await gradeRead(alternative, equivalent, byTask.get('c1-orders'))).feedback, '');
} finally {
  await Promise.all([db.close(), alternative.close()]);
}
console.log(JSON.stringify({
  units: route.length, lessons: courseLessons.length, library: libraryLessons.length, tasks: allTasks.length, executable,
  altered, checkpoints: checkpoints.length, projects: cases.length
}));
