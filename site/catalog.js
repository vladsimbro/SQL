import { modules, glossary, exercises, schema, seedSQL } from './data/curriculum.js';
import { sandboxTaskTopics } from './data/sandbox-tasks.js';
import { cumulativeCheckpoints } from './data/checkpoints.js';
import { route } from './route.js';
import { checkpoints, workshopTasks } from './challenges.js';
import { cases } from './cases.js';

export { modules, glossary, schema, seedSQL, route, cases, checkpoints, workshopTasks, cumulativeCheckpoints };
export const courseLessons = route.flatMap((unit, index) => unit.lessons.map(lesson => ({ ...lesson, unit, unitIndex: index })));
export const libraryLessons = modules.flatMap(unit => unit.lessons.map((lesson, index) => ({ ...lesson, unit, index })));
const legacyTasks = exercises.map(item => ({
  ...item, category: 'bank', unit: modules.find(unit => unit.id === item.m)?.title,
  prompt: item.task, strictNames: true
}));
export const variants = sandboxTaskTopics.flatMap(topic => topic.tasks.map(item => ({
  ...item, category: 'variant', unit: topic.title, mode: 'select', strictNames: false
})));
export const practiceTasks = [
  ...workshopTasks.map(item => ({ ...item, category: 'lesson', unit: courseLessons.find(lesson => lesson.id === item.lesson)?.unit.title })),
  ...legacyTasks
];
export const checkpointTasks = [
  ...checkpoints.flatMap(check => check.tasks.map(item => ({ ...item, parent: check.id, category: 'check' }))),
  ...cumulativeCheckpoints.flatMap(check => check.tasks.map(item => ({ ...item, parent: check.id, category: 'check', mode: 'select', strictNames: false, variant: true })))
];
export const caseTasks = cases.flatMap(project => project.tasks.map(item => ({ ...item, parent: project.id, category: 'project' })));
export const allTasks = [...practiceTasks, ...variants, ...checkpointTasks, ...caseTasks];
export const byTask = new Map(allTasks.map(item => [item.id, item]));
export const levelLabel = { lesson: 'Практика урока', bank: 'Банк задач', variant: 'Вариант для повторения', check: 'Контрольная', project: 'Проект' };

export const sources = [
  ['Учебник PostgreSQL', 'https://www.postgresql.org/docs/16/tutorial.html'],
  ['CTE и WITH', 'https://www.postgresql.org/docs/16/queries-with.html'],
  ['Оконные функции', 'https://www.postgresql.org/docs/16/tutorial-window.html'],
  ['Упражнения SQLBolt', 'https://sqlbolt.com/lesson/select_queries_introduction'],
  ['Разбор проекта DataLemur', 'https://datalemur.com/sql-tutorial/instacart-sql-data-analytics-case-study'],
  ['Документация Metabase', 'https://www.metabase.com/docs/latest/'],
  ['PostgreSQL в браузере (PGlite)', 'https://pglite.dev/docs/']
];
