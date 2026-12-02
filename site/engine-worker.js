import { PGlite } from './vendor/index.js';
import { byTask, seedSQL } from './catalog.js';
import { variation } from './fixture.js';
import { compare, gradeRead, observeMutation, oneStatement, readonly } from './grader.js';

async function createDatabase(alternate = false) {
  const db = await PGlite.create();
  try {
    await db.exec(alternate ? seedSQL + variation : seedSQL);
    return db;
  } catch (error) {
    await db.close();
    throw error;
  }
}

let main;
let alternate;
const expected = new Map();
const solutionFor = async (task, evaluate, dataset = 'main') => {
  const key = dataset + ':' + task.id;
  if (!expected.has(key)) expected.set(key, await evaluate(task.solution));
  return expected.get(key);
};

async function execute({ sql, taskId }) {
  if (!taskId) {
    main ??= await createDatabase();
    return { result: await readonly(main, oneStatement(sql)) };
  }
  const task = byTask.get(taskId);
  if (!task) throw new Error('Задание не найдено.');
  if (['mutation', 'transaction'].includes(task.mode)) {
    const evaluate = value => observeMutation(createDatabase, value, task);
    const result = await evaluate(sql);
    const feedback = compare(result, await solutionFor(task, evaluate), task);
    return { result, feedback, passed: !feedback };
  }
  main ??= await createDatabase();
  const query = oneStatement(sql);
  const primary = await gradeRead(main, query, task, task.mode === 'explain' ? undefined :
    await solutionFor(task, value => readonly(main, oneStatement(value))));
  if (primary.feedback || !task.variant) return { ...primary, passed: !primary.feedback };
  alternate ??= await createDatabase(true);
  const secondary = await gradeRead(alternate, query, task,
    await solutionFor(task, value => readonly(alternate, oneStatement(value)), 'alternate'));
  return {
    ...primary, passed: !secondary.feedback,
    feedback: secondary.feedback ? 'На исходных данных верно. На проверочном наборе есть расхождение. ' + secondary.feedback : ''
  };
}

self.onmessage = async ({ data }) => {
  try {
    const start = performance.now();
    const outcome = await execute(data);
    const { rows, fields } = outcome.result;
    self.postMessage({
      ...outcome, id: data.id, elapsed: Math.round(performance.now() - start),
      result: { count: rows.length, rows: rows.slice(0, 100), columns: fields.map(field => field.name) }
    });
  } catch (error) {
    self.postMessage({ id: data.id, error: error.message, code: error.code });
  }
};
