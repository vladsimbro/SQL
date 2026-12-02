Warning: truncated output (original token count: 41021)
Total output lines: 1450

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { modules, learningTracks, exercises, schema, seedSQL, glossary, reference } from '../curriculum.js';
import { migrateProgress, getTrackProgress, findNextLesson } from '../progress-utils.js';
import { sandboxTaskTopics, sandboxTaskCount } from '../sandbox-tasks.js';
import { projects, projectTaskCount } from '../projects.js';
import { projectOracles } from './project-oracles.mjs';
import { BACKUP_FORMAT, BACKUP_VERSION, BACKUP_STORAGE_KEYS, createBackup, parseBackup, restoreBackup } from '../backup-utils.js';
import { buildQuizOptionOrders, quizOptionKey } from '../quiz-options.js';

const curriculumSource = await readFile(new URL('../curriculum.js', import.meta.url), 'utf8');
const appSource = (await readFile(new URL('../app.js', import.meta.url), 'utf8')).replaceAll('\r\n', '\n');
const sqlUtilsSource = await readFile(new URL('../sql-utils.js', import.meta.url), 'utf8');
const htmlSource = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const cssSource = await readFile(new URL('../styles.css', import.meta.url), 'utf8');
assert.ok(cssSource.includes('--surface:var(--panel)') && cssSource.includes('--accent-soft:color-mix'), 'Theme surface aliases must be defined instead of relying on invalid CSS declarations');
assert.ok(cssSource.includes('--radius-lg:16px') && cssSource.includes('--space-4:16px') && cssSource.includes('--control-height:40px'), 'Shared spacing, radius and control tokens must be present');
assert.ok(cssSource.includes(':root.light{') && cssSource.includes('--surface:#fff') && cssSource.includes('--focus-ring:#6657e8'), 'Light theme must define its own surface and focus tokens');
assert.ok(cssSource.includes('.btn{min-height:var(--control-height)') && cssSource.includes('.lesson-card') && cssSource.includes('.project-card'), 'Shared design tokens must be applied to primary controls and learning surfaces');
assert.equal(cssSource.split('/* Module assessments */').length-1, 1, 'Module assessment styles must have one source of truth');
const projectsSource = await readFile(new URL('../projects.js', import.meta.url), 'utf8');
const buildVersion = JSON.parse(await readFile(new URL('../version.json', import.meta.url), 'utf8')).build;
const quizOptionOrders = buildQuizOptionOrders(modules);
for (const track of learningTracks) {
  const questions = modules.filter(module => module.track === track.id).flatMap(module => [
    ...module.lessons.flatMap(lesson => lesson.quiz || []),
    ...(module.quiz || [])
  ]);
  const normalizedQuestionText = question => question.question.replace(/\s+/g, ' ').trim().toLowerCase();
  assert.equal(new Set(questions.map(normalizedQuestionText)).size, questions.length, `Quiz questions must not repeat within the ${track.id} learning route`);
  assert.ok(questions.every(question => new Set(question.options).size === question.options.length), `Quiz options must be distinct in the ${track.id} learning route`);
  const uniqueQuestions = [...new Map(questions.map(question => [quizOptionKey(question, track.id), question])).values()];
  const positionCounts = [0, 0, 0, 0];
  for (const question of uniqueQuestions) {
    const order = quizOptionOrders.get(quizOptionKey(question, track.id));
    assert.ok(order && order.length === question.options.length && new Set(order).size === question.options.length, `Quiz option order must be a permutation for "${question.question}"`);
    assert.equal(order[question.answer === undefined ? -1 : order.indexOf(question.answer)], question.answer, `Correct answer index must remain stable for "${question.question}"`);
    positionCounts[order.indexOf(question.answer)] += 1;
  }
  assert.ok(Math.max(...positionCounts) - Math.min(...positionCounts) <= 1, `Correct answer positions must be evenly distributed in ${track.id}: ${positionCounts.join(', ')}`);
}
assert.ok(appSource.includes('buildQuizOptionOrders(modules)') && appSource.includes('quizOptionKey(question,selected.track)'), 'Lesson and module assessments must use deterministic shuffled options while retaining original answer indexes');

const importedAssetVersions = [...appSource.matchAll(/from\s+['"]\.\/[^'"]+\.js\?v=([^'"]+)['"]/g)].map(match => match[1]);
assert.equal(importedAssetVersions.length, 10, 'Application must import curriculum, cumulative checkpoints, workshops, insights, sandbox, SQL, progress, projects, backup, and quiz options');
assert.ok(importedAssetVersions.every(version => version === buildVersion), 'Local JavaScript imports must use the current release build to avoid stale cached curriculum and SQL utilities');
assert.ok(appSource.includes("from './backup-utils.js?v=" + buildVersion + "'"), 'The backup utility must be loaded from the current app build');
assert.ok(appSource.includes("from './checkpoints.js?v=" + buildVersion + "'"), 'Cumulative SQL checkpoint bank must use the current app build');
assert.ok(appSource.includes("from './lesson-workshops.js?v=" + buildVersion + "'"), 'All lesson workshops must use the matching version');
assert.ok(appSource.includes("from './lesson-insights.js?v=" + buildVersion + "'"), 'All individual deep-dives must use matching version');
assert.ok(appSource.includes('getLessonInsight(m.id,m.lessons.findIndex'), 'Lesson explanations must include course-specific reasoning beyond the short intro');
assert.ok(appSource.includes('renderLessonWorkshop(l,m,state.lessonIndex)') && appSource.includes('renderLessonInlinePractice(l)'), 'All lessons must render a reasoning lab and their linked graded SQL tasks in context');
assert.ok(appSource.includes('renderLessonMastery(l,m,state.lessonIndex)') && appSource.includes('refreshLessonMastery()'), 'Every lesson must distinguish reading, understanding and verified SQL practice instead of claiming instant mastery');
assert.ok(appSource.includes('checkCheckpointTask()') && appSource.includes('renderCheckpointCards(state.assessmentTrack)'), 'Checkpoint results must be integrated into the existing assessments route');
assert.ok(appSource.includes('data-action="export-backup"') && appSource.includes('data-action="import-backup"'), 'The dashboard must expose both backup actions');
assert.ok(appSource.includes('prepareImportedBackup(backup)') && appSource.includes('restoreBackup(localStorage'), 'Import must normalize legacy progress and restore supported local state');


const coreLessonIds = modules.filter(module => module.track === 'core').flatMap(module => module.lessons.map(lesson => lesson.id));
const optionalLessonIds = modules.filter(module => module.track === 'postgresql').flatMap(module => module.lessons.map(lesson => lesson.id));
assert.deepEqual(learningTracks.map(track => track.id), ['core','postgresql'], 'Only implemented courses must be listed in the catalog');
for (const track of learningTracks) {
  assert.ok(track.title && track.courseLevel && track.courseAudience && track.coursePrerequisites && track.courseGoal, 'Every listed course must define its identity, audience, prerequisites, and learning goal');
  assert.ok(track.moduleIds.length > 0 && modules.some(module => module.track === track.id), 'Every listed course must have a real curriculum');
}
assert.ok(appSource.includes('function renderCourses()') && appSource.includes('data-open-course='), 'The app must render and open the standalone course catalog');
assert.ok(htmlSource.includes('data-nav="progress"') && appSource.includes('function renderProgress()') && appSource.includes('progress:renderProgress'), 'Progress must be a dedicated top-level screen, not only a sidebar summary');
assert.ok(appSource.includes("'progress'") && appSource.includes("progress:'Прогресс'"), 'Progress must support direct URL routing and display the correct navigation label');
assert.ok(cssSource.includes('.progress-course-grid') && cssSource.includes('.progress-project-grid') && cssSource.includes('@media(max-width:560px)'), 'The progress screen must have dedicated responsive course and project layouts');
assert.ok(appSource.includes('function renderCourseSubnav(') && appSource.includes('data-course-nav=') && appSource.includes("renderCourseSubnav('roadmap'") && appSource.includes("renderCourseSubnav('study'") && appSource.includes("renderCourseSubnav('practice'") && appSource.includes("renderCourseSubnav('assessment'"), 'The four course views must share contextual navigation');
assert.ok(appSource.includes('if(el.dataset.courseNav)') && appSource.includes('state.roadmapTrack=state.practiceTrack=state.assessmentTrack=track.id'), 'Course navigation must preserve one selected track across all views');
assert.ok(appSource.includes("button.setAttribute('aria-current','page')") && appSource.includes("button.removeAttribute('aria-current')"), 'The active top-level route must be exposed semantically to assistive technology');

assert.ok(appSource.includes('[data-open-course]'), 'Course catalog actions must be included in delegated click handling');
assert.ok(appSource.includes('[data-practice-track]') && appSource.includes('state.practiceTrack=track.id'), 'Practice must allow selecting a separate course');
assert.ok(appSource.includes('moduleById(exercise.m)?.track===state.practiceTrack'), 'Practice exercises must be filtered by the selected course');
assert.ok(appSource.includes('state.view===\'practice\'?state.practiceTrack'), 'The global progress indicator must follow the selected practice course');
assert.ok(learningTracks.every(track => exercises.some(exercise => modules.find(module => module.id === exercise.m)?.track === track.id)), 'Every course must have its own linked practice tasks');
assert.ok(appSource.includes('moduleLessons(m.track).map(mod=>'), 'A lesson sidebar must show only modules from the active course');
assert.ok(htmlSource.includes('data-nav="courses"'), 'The primary navigation must expose the course catalog');
assert.ok(cssSource.includes('.course-grid') && cssSource.includes('.course-card'), 'The course catalog must have dedicated responsive styles');
assert.ok(htmlSource.includes('data-nav="projects"') && appSource.includes('function renderProjects()') && appSource.includes('function renderProject()'), 'Standalone business projects must have a dedicated navigation section and workspace');
assert.ok(cssSource.includes('.project-grid') && cssSource.includes('.project-workspace') && cssSource.includes('.project-wrapup-grid'), 'The projects area and final analysis stage must have dedicated responsive layout styles');
assert.equal(projects.length, 3, 'The platform must show the three defined practical project tracks');
assert.equal(projectTaskCount, 9, 'The project catalog must contain nine self-contained tasks');
assert.equal(projects.reduce((sum,project)=>sum+project.tasks.length,0),projectTaskCount);
assert.deepEqual(projects.map(project => project.id), ['ecommerce','delivery','product'], 'The three published project identities must remain stable');
assert.deepEqual(projects.map(project => project.tasks.map(task => task.id)), [
  ['ecommerce-monthly-net-revenue','ecommerce-cohort-retention','ecommerce-repeat-customers'],
  ['delivery-sla-by-store','delivery-percentiles-by-store','delivery-cancellations-by-channel'],
  ['product-session-funnel','product-monthly-active-users','product-cohort-retention']
], 'All existing project task IDs and their learning order must remain stable');
for (const project of projects) {
  assert.ok(project.context && project.objective && project.dataset && project.audience, `Project ${project.id} must explain context, goal, audience, and data`);
  assert.ok(project.wrapUp && project.wrapUp.title && project.wrapUp.notePrompt && project.wrapUp.limitation, `Project ${project.id} must define a final analytical write-up and data limitations`);
  assert.ok(project.wrapUp.checks.length >= 3 && project.wrapUp.prompts.length >= 3, `Project ${project.id} must guide data-quality checks and business conclusions`);
  assert.ok(project.wrapUp.review.prompt && project.wrapUp.review.options.length === 3 && Number.isInteger(project.wrapUp.review.correctIndex) && project.wrapUp.review.correctIndex >= 0 && project.wrapUp.review.correctIndex < 3 && project.wrapUp.review.explanation, `Project ${project.id} must include a validated interpretation question`);
  for (const task of project.tasks) {
    assert.ok(task.id && task.title && task.brief && task.conditions && task.expected && task.solution, `Project task ${task.id} must include a brief, conditions, expected output, and a hidden reference solution`);
    assert.match(task.solution.trim(), /^(WITH|SELECT)\b/i, `Project task ${task.id} must use SELECT or WITH ... SELECT`);
  }
}
assert.ok(appSource.includes('sql-academy-project-progress-v1') && appSource.includes('sql-academy-project-drafts-v1') && appSource.includes('sql-academy-project-notes-v1') && appSource.includes('sql-academy-project-reviews-v1'), 'Project completion, SQL drafts, analytical notes, and review answers must persist separately from course progress');
assert.ok(appSource.includes('function renderProjectWrapUp(project,unlocked)') && appSource.includes('data-project-review=') && appSource.includes('data-project-conclusion='), 'Projects must unlock a final analysis stage with a saved conclusion draft and interpretation check');
assert.ok(appSource.includes('resultMatches(normalizeResult(actual),normalizeResult(expected)'), 'Project answers must be checked by executing and comparing query results');
assert.deepEqual(getTrackProgress(modules, new Set(), 'core'), { completed: 0, total: 112, percent: 0 }, 'An empty core route must start at 0% of its own 112 lessons');
assert.deepEqual(getTrackProgress(modules, new Set(optionalLessonIds), 'core'), { completed: 0, total: 112, percent: 0 }, 'Completing optional PostgreSQL lessons must not change core-route progress');
assert.deepEqual(getTrackProgress(modules, new Set(coreLessonIds), 'core'), { completed: 112, total: 112, percent: 100 }, 'Completing the core route must reach 100% independently of PostgreSQL');
const nextAfterCore = findNextLesson(modules, new Set(coreLessonIds));
assert.equal(nextAfterCore.module.track, 'postgresql', 'The next lesson after the core route must belong to the optional PostgreSQL route');
assert.equal(nextAfterCore.index, 0, 'The next lesson resolver must select the first incomplete PostgreSQL lesson');
assert.equal(findNextLesson(modules, new Set([...coreLessonIds, ...optionalLessonIds])), null, 'The next lesson resolver must return null after both routes are complete');
assert.equal(appSource.split('findNextLesson(modules,state.completedLessons)').length - 1, 2, 'Dashboard preview and continue handler must share the same next-lesson resolver');

const selectModuleForMigration = modules.find(module => module.id === 'select');
const legacyProgress = migrateProgress({
  lessons: ['select:0', 'select:0', 'missing:999'],
  exercises: ['e1', 'e1', null],
  quizAnswers: { 'select:0:1': 2 },
  exerciseQuizAnswers: { e1: 3 },
  assessmentResults: { select: { attempts: 1, bestScore: 3, passed: true } }
}, modules);
assert.deepEqual(legacyProgress.progress.lessons, [selectModuleForMigration.lessons[0].id], 'Legacy positional lesson IDs must migrate to stable IDs and remove duplicates or unknown lessons');
assert.deepEqual(legacyProgress.progress.quizAnswers, { [selectModuleForMigration.lessons[0].id + ':1']: 2 }, 'Legacy lesson quiz keys must migrate with their stable lesson ID');
assert.deepEqual(legacyProgress.progress.exercises, ['e1'], 'Duplicate and malformed exercise progress entries must be normalized');
assert.deepEqual(legacyProgress.progress.exerciseQuizAnswers, { e1: 3 }, 'Exercise quiz answers must survive progress migration');
assert.deepEqual(legacyProgress.progress.assessmentResults, { select: { attempts: 1, bestScore: 3, passed: true } }, 'Assessment results must survive progress migration');
assert.equal(legacyProgress.changed, true, 'Legacy progress must be marked for one-time persistence');
assert.equal(migrateProgress(legacyProgress.progress, modules).changed, false, 'Stable progress must not be rewritten on every page load');
assert.ok(curriculumSource.includes('export const exercises = ['), 'Practice exercises must be exported as a named dataset');
assert.ok(curriculumSource.includes('export const learningTracks = [') && curriculumSource.includes('export const exercises = ['), 'Learning routes and practice arrays must be exported separately');
assert.ok(Array.isArray(glossary) && glossary.length >= 30, 'Glossary must contain at least 30 usable terms');
assert.ok(Array.isArray(reference) && reference.length >= 8, 'SQL quick reference must contain usable topic groups');
assert.ok(exercises.every(exercise => ['select','explain','mutation','transaction'].includes(exercise.mode)), 'Every exercise must have a supported explicit mode');
assert.equal(exercises.filter(exercise => exercise.mode === 'select').length, 90, 'Expected 90 SELECT exercises');
assert.equal(exercises.filter(exercise => exercise.mode === 'explain').length, 4, 'Expected four EXPLAIN exercises');
assert.equal(exercises.filter(exercise => exercise.mode === 'mutation').length, 32, 'Expected thirty-two mutation exercises');
assert.equal(exercises.filter(exercise => exercise.mode === 'transaction').length, 4, 'Expected four transaction exercises');
assert.equal(exercises.length, 130, 'Expected 130 total practice exercises');
assert.ok(exercises.every(exercise => modules.some(module => module.id === exercise.m)), 'Every exercise must belong to a real module');
const linkedPracticeExercises = modules.flatMap(module => module.lessons.flatMap(lesson =>
  (lesson.practiceIds || []).map(id => ({ id, moduleId: module.id, lessonId: lesson.id }))
));
assert.equal(linkedPracticeExercises.length, exercises.length, 'Every runnable exercise must be linked from a lesson exactly once');
assert.equal(new Set(linkedPracticeExercises.map(link => link.id)).size, exercises.length, 'A practice exercise must not be linked from multiple lessons');
assert.deepEqual(
  linkedPracticeExercises.map(link => link.id).sort(),
  exercises.map(exercise => exercise.id).sort(),
  'Every runnable exercise must be reachable from the lesson practice links'
);
assert.ok(linkedPracticeExercises.every(link => exercises.find(exercise => exercise.id === link.id)?.m === link.moduleId), 'A lesson must link only to exercises from its own module');

const fanoutLesson = modules.find(module => module.id === 'joins')?.lessons.find(lesson => lesson.id === 'joins.fan-out-pochemu-join-umnozhaet-stroki');
assert.deepEqual(fanoutLesson?.practiceIds, ['e103'], 'The fan-out lesson must link its dedicated practice exercise exactly once');
assert.ok(exercises.some(exercise => exercise.id === 'e103' && exercise.m === 'joins'), 'Fan-out practice must be registered in the JOIN exercise bank');
assert.ok(appSource.includes("from './sql-utils.js?v="), 'Application must use the shared SQL parser module');
assert.ok(appSource.includes("render();\ninitDatabase();"), 'The application shell must render before PostgreSQL initialization begins');
assert.ok(appSource.includes("state.engineLoading=true") && appSource.includes("state.engineError="), 'Database startup must expose loading and recoverable error states');
assert.ok(appSource.includes('data-action="retry-engine"'), 'A database startup error must offer an in-app retry action');
assert.ok(appSource.includes("!state.engineReady||!state.db"), 'Database-dependent actions must be guarded until initialization finishes');
assert.ok(/setMobileMenuOpen\s*=\s*\(open/.test(appSource), 'Mobile navigation must use one function to synchronize its open state');
assert.ok(appSource.includes("event.key==='Escape'") && appSource.includes("restoreFocus:true"), 'Escape must close the mobile menu and restore focus to its trigger');
assert.ok(appSource.includes("window.addEventListener('resize'"), 'Switching to desktop width must close and reset the mobile menu');
assert.ok(appSource.includes("button.setAttribute('aria-expanded',String(expanded))"), 'The mobile menu must keep aria-expanded synchronized with its visual state');
assert.ok(htmlSource.includes('aria-controls="sidebar"') && htmlSource.includes('aria-expanded="false"'), 'The mobile menu button must declare its controlled navigation and initial collapsed state');
assert.equal(appSource.split('await loadPGliteModule()').length - 1, 3, 'All browser PGlite entry points must use the retryable module loader');
assert.ok(appSource.includes('let pgliteImportAttempt = 0;') && appSource.includes('pgliteModulePromise = null;') && appSource.includes('${PGLITE_MODULE_URL}?sql-academy-attempt=${attempt}'), 'A failed PGlite module request must be retried with a fresh URL so the browser does not reuse its failed module-map entry');
assert.ok(!appSource.includes("import('https://cdn.jsdelivr.net/npm/@electric-sql/pglite@0.5.15/dist/index.js')"), 'Browser PGlite loading must not reuse a single unversioned dynamic-import URL');
const sqlLexer = new Function(sqlUtilsSource.replaceAll('export function ', 'function ') + '; return { firstSqlKeyword, sqlAfterKeyword, explainStatementKeyword, explainStatementBody, readOnlyQueryKeyword, splitStatements };')();
for (const project of projects) for (const task of project.tasks) {
  assert.equal(sqlLexer.readOnlyQueryKeyword(task.solution),'SELECT', `Project task ${task.id} must be a read-only SELECT/CTE`);
}
assert.equal(sqlLexer.firstSqlKeyword("-- leading comment\nSELECT 1"), 'SELECT', 'Leading line comments must be ignored');
assert.equal(sqlLexer.firstSqlKeyword('/* outer /* nested */ comment */ WITH q AS (SELECT 1) SELECT * FROM q'), 'WITH', 'Nested block comments must be ignored');
assert.equal(sqlLexer.firstSqlKeyword(sqlLexer.sqlAfterKeyword('EXPLAIN /* comment */ SELECT 1', 'EXPLAIN')), 'SELECT', 'Comments after EXPLAIN must be ignored');
assert.equal(sqlLexer.explainStatementKeyword('EXPLAIN ANALYZE SELECT 1'), 'SELECT', 'EXPLAIN ANALYZE must be accepted');
assert.equal(sqlLexer.explainStatementKeyword('EXPLAIN FORMAT JSON SELECT 1'), 'SELECT', 'EXPLAIN FORMAT JSON must be accepted');
assert.equal(sqlLexer.explainStatementBody('EXPLAIN FORMAT JSON SELECT order_id FROM orders'), 'SELECT order_id FROM orders', 'EXPLAIN FORMAT JSON options must be removed before task-specific validation');
assert.equal(sqlLexer.explainStatementBody('EXPLAIN (ANALYZE, BUFFERS) SELECT 1'), 'SELECT 1', 'Parenthesized EXPLAIN options must be removed before task-specific validation');
assert.equal(sqlLexer.explainStatementKeyword('EXPLAIN (ANALYZE, BUFFERS) SELECT 1'), 'SELECT', 'EXPLAIN options must be accepted');
assert.equal(sqlLexer.explainStatementKeyword('EXPLAIN (FORMAT JSON) WITH q AS (SELECT 1) SELECT * FROM q'), 'SELECT', 'EXPLAIN FORMAT JSON with CTE must be accepted');
assert.equal(sqlLexer.readOnlyQueryKeyword('WITH q AS (SELECT 1) SELECT * FROM q'), 'SELECT', 'Read-only CTE must be accepted');
assert.equal(sqlLexer.readOnlyQueryKeyword('WITH q AS (DELETE FROM orders RETURNING *) SELECT * FROM q'), '', 'Data-modifying CTE must be rejected in read-only exercises');
assert.equal(sqlLexer.readOnlyQueryKeyword('WITH RECURSIVE n(x) AS (VALUES (1) UNION ALL SELECT x+1 FROM n WHERE x<3) SELECT * FROM n'), 'SELECT', 'Recursive CTE with VALUES anchor must be accepted');
assert.equal(sqlLexer.readOnlyQueryKeyword('WITH q AS MATERIALIZED (SELECT 1) SELECT * FROM q'), 'SELECT', 'MATERIALIZED CTE must be accepted');
assert.equal(sqlLexer.readOnlyQueryKeyword('WITH q AS NOT MATERIALIZED (SELECT 1) SELECT * FROM q'), 'SELECT', 'NOT MATERIALIZED CTE must be accepted');
assert.equal(sqlLexer.readOnlyQueryKeyword('WITH RECURSIVE n(x) AS (VALUES (1) UNION ALL SELECT x+1 FROM n WHERE x<3) SELECT * FROM n'), 'SELECT', 'Recursive CTE with VALUES anchor must be accepted');
assert.equal(sqlLexer.readOnlyQueryKeyword(String.raw`WITH q AS (SELECT E'it\'s;ok') SELECT * FROM q`), 'SELECT', 'Escaped strings inside CTE bodies must be parsed safely');
assert.equal(sqlLexer.splitStatements("SELECT ';'; SELECT 2;").length, 2, 'Semicolons inside string literals must not split statements');
assert.deepEqual(sqlLexer.splitStatements(String.raw`SELECT E'it\'s; still text'; SELECT 2;`).map(sqlLexer.firstSqlKeyword), ['SELECT','SELECT'], 'Escaped E-string quotes must not split statements');
assert.equal(exercises.filter(exercise => exercise.orderMatters).length, 12, 'Expected 12 ordering-sensitive tasks');
assert.equal(sqlLexer.splitStatements('DO $body$ BEGIN PERFORM 1; PERFORM 2; END $body$; SELECT 3;').length, 2, 'Dollar-quoted procedural blocks must remain a single statement');
for (const exercise of exercises.filter(e => e.mode === 'select')) assert.equal(sqlLexer.readOnlyQueryKeyword(exercise.solution), 'SELECT', `Exercise ${exercise.id} must be a read-only SELECT`);
for (const exercise of exercises.filter(e => e.mode === 'explain')) assert.equal(sqlLexer.explainStatementKeyword(exercise.solution), 'SELECT', `Exercise ${exercise.id} must EXPLAIN a SELECT`);
const insertSelectExercise = exercises.find(exercise => exercise.id === 'e67');
assert.equal(sqlLexer.splitStatements(insertSelectExercise.solution).length, 2, 'INSERT ... SELECT practice may create a staging table and then insert rows');
assert.deepEqual(sqlLexer.splitStatements(insertSelectExercise.solution).map(sqlLexer.firstSqlKeyword), ['CREATE','INSERT'], 'Multi-statement mutation practice must use only allowed mutation statements');
assert.ok(appSource.includes("if(ex.mode==='explain')"), 'EXPLAIN mode must be handled separately from normal SELECT exercises');
assert.ok(appSource.includes('readOnlyQueryKeyword(parts[0])'), 'SELECT exercises must validate read-only SELECT/CTE statements');
assert.ok(appSource.includes('explainStatementKeyword(parts[0])'), 'EXPLAIN exercises must parse EXPLAIN options and CTEs');
assert.ok(appSource.includes('reference.map(g=>') && appSource.includes('glossary.map(g=>'), 'Reference and glossary views must render their datasets');
assert.ok(appSource.includes('preserveOrder=false'), 'Result normalization must support order-sensitive exercises');
assert.ok(appSource.includes('function lessonFocusTokens') && appSource.includes('function renderAnnotatedSql') && appSource.includes('function renderExampleBreakdown'), 'SQL explanations must be contextual and concise');
const walkthroughLessons = modules.flatMap(module => module.lessons.filter(lesson => lesson.walkthrough));
assert.equal(walkthroughLessons.length, 42, 'Only substantive, hand-authored worked scenarios should remain');
assert.ok(walkthroughLessons.every(lesson => lesson.walkthrough.title && lesson.walkthrough.scenario && lesson.walkthrough.steps?.length >= 3 && lesson.walkthrough.result && lesson.walkthrough.pitfall), 'Every retained worked scenario must include context, reasoning, result and pitfall');
const nullWalkthroughLesson = modules.find(module => module.id === 'where').lessons.find(lesson => lesson.id === 'where.is-distinct-from-i-sravnenie-s-null');
assert.ok(nullWalkthroughLesson.walkthrough.steps.length >= 4, 'NULL comparison must have a multi-step worked explanation');
assert.ok(nullWalkthroughLesson.walkthrough.steps.some(step => step.includes('UNKNOWN')) && nullWalkthroughLesson.walkthrough.steps.some(step => step.includes('IS DISTINCT FROM')), 'NULL walkthrough must explain three-valued logic and the NULL-safe comparison');
const fanOutWalkthroughLesson = modules.find(module => module.id === 'joins').lessons.find(lesson => lesson.id === 'joins.fan-out-pochemu-join-umnozhaet-stroki');
assert.ok(fanOutWalkthroughLesson.walkthrough.steps.some(step => step.includes('3 × 2 = 6')) && fanOutWalkthroughLesson.walkthrough.steps.some(step => step.includes('2 400 вместо 1 200')), 'Fan-out walkthrough must quantify row multiplication and metric inflation');
assert.ok(fanOutWalkthroughLesson.walkthrough.steps.some(step => step.includes('SUM(quantity * unit_price)')) && fanOutWalkthroughLesson.walkthrough.result.includes('1 200'), 'Fan-out walkthrough must show pre-aggregation to the correct order grain');
assert.ok(modules.every(module => module.lessons.every(lesson => !lesson.walkthrough || !lesson.walkthrough.scenario.startsWith('Представь, что ты решаешь рабочую задачу'))), 'Generic template walkthroughs must not be shown');
const explanationStart = appSource.indexOf('function lessonFocusTokens');
const explanationEnd = appSource.indexOf('function renderWorkedExample', explanationStart);
const explanationCode = appSource.slice(explanationStart, explanationEnd);
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const explanationApi = new Function('esc','sqlTokenTips', explanationCode + '; return { lessonFocusTokens, renderAnnotatedSql, renderExampleBreakdown };')(escapeHtml, {
  JOIN:'Joins tables.', LEFT:'Keeps all rows from the left side.', ON:'Defines the join condition.',
  SELECT:'Selects output columns.', FROM:'Defines the source.', WHERE:'Filters rows.',
  SET:'Assigns new values to columns in an UPDATE statement.',
  ANALYZE:'Executes the statement and reports actual plan statistics.'
});
const joinLesson = { title: 'INNER JOIN и LEFT JOIN', simple: 'Соединение таблиц по ключам.' };
const joinHtml = explanationApi.renderAnnotatedSql("SELECT o.id FROM orders o LEFT JOIN customers c ON c.id = o.customer_id WHERE o.id = 7 -- note", joinLesson);
assert.ok(joinHtml.includes('data-tip=') && joinHtml.includes('>LEFT</span>') && joinHtml.includes('>JOIN</span>') && joinHtml.includes('>ON</span>'), 'JOIN topic should highlight only relevant join syntax');
assert.ok(!joinHtml.includes('>SELECT</span>') && !joinHtml.includes('>FROM</span>') && !joinHtml.includes('>orders</span>') && !joinHtml.includes('>7</span>') && !joinHtml.includes('>note</span>'), 'Unrelated clauses, identifiers, numbers and comments must not be highlighted');
const neutralHtml = explanationApi.renderAnnotatedSql("SELECT 'COUNT(*)' AS label, 12 FROM orders -- comment", { title: 'Клиент и сервер' });
assert.ok(!neutralHtml.includes('data-tip='), 'Unrelated lessons must not highlight generic SQL tokens or literals');
const aliasedUpdateHtml = explanationApi.renderAnnotatedSql(
  "UPDATE orders AS o SET status = 'cancelled' WHERE o.order_id = 102;",
  { title: 'UPDATE', tipTokens: ['SET'] }
);
assert.ok(aliasedUpdateHtml.includes('>SET</span>'), 'SET tooltip must recognize UPDATE targets with an explicit alias');
const explainAnalyzeHtml = explanationApi.renderAnnotatedSql(
  'EXPLAIN (ANALYZE, BUFFERS) SELECT order_id FROM orders;',
  { title: 'EXPLAIN', tipTokens: ['ANALYZE'] }
);
assert.ok(explainAnalyzeHtml.includes('>ANALYZE</span>'), 'ANALYZE tooltip must recognize parenthesized EXPLAIN options');
const breakdown = explanationApi.renderExampleBreakdown("SELECT o.id\nFROM orders o\nLEFT JOIN customers c\nON c.id = o.customer_id\nWHERE o.id = 7\n-- comment", joinLesson);
assert.ok(breakdown.includes('Ключевые части запроса') && breakdown.includes('LEFT JOIN') && breakdown.includes('Задаёт ключ сопоставления таблиц.'));
assert.ok(!breakdown.includes('SELECT o.id') && !breakdown.includes('WHERE o.id') && !breakdown.includes('-- comment') && !breakdown.includes('Эта строка уточняет'), 'Breakdown must omit unrelated clauses, comments and generic filler');
assert.ok(appSource.includes('function renderWorkedExample') && appSource.includes('renderWorkedExample(l.walkthrough)'), 'Worked lesson scenarios must be rendered in the lesson page');
assert.ok(cssSource.includes('.worked-example') && cssSource.includes('.worked-steps'), 'Worked scenarios must have dedicated responsive styling');

assert.ok(cssSource.includes('.sql-tooltip') && cssSource.includes('.breakdown-list'), 'SQL hover explanations and walkthroughs must have dedicated styles');
assert.equal(modules.find(module => module.id === 'performance').lessons.length, 16, 'Optimization stage must contain sixteen focused lessons');
assert.ok(appSource.includes('meta[name="theme-color"]'), 'Theme toggle must update browser theme color');
assert.ok(htmlSource.includes('data-nav="reference"') && htmlSource.includes('data-nav="glossary"'), 'Reference and glossary navigation buttons must exist');
assert.ok(cssSource.includes(':root.light .CodeMirror') && cssSource.includes(':root.light .reference-card') && cssSource.includes(':root.light .glossary-item'), 'Light theme must style the editor, reference and glossary');

const ids = new Set(modules.map(module => module.id));
assert.equal(modules.reduce((sum, module) => sum + module.lessons.length, 0), 173, 'Expected 173 lessons');
assert.equal(modules.filter(module=>module.track==='core').reduce((sum,module)=>sum+module.lessons.length,0),112,'Expected 112 lessons in the core analyst route');
assert.equal(modules.filter(module=>module.track==='postgresql').reduce((sum,module)=>sum+module.lessons.length,0),61,'Expected 61 lessons in the optional PostgreSQL route');
assert.ok(appSource.includes("const core=moduleLessons('core')")&&appSource.includes('const trackModules=moduleLessons(m.track)'), 'Continue and lesson navigation must stay inside the selected learning route');
assert.equal(glossary.length, 72, 'Expected 72 glossary terms');
assert.equal(reference.length, 13, 'Expected 13 reference groups');
const allRandomTasks = sandboxTaskTopics.flatMap(topic => topic.tasks);
const normalizeRandomTaskText = value => value.replace(/ Вариант №\d+:.*$/, '').replace(/\s+/g, ' ').trim();
assert.equal(new Set(allRandomTasks.map(task => task.id)).size, 350, 'Random task IDs must be globally unique');
for (const topic of sandboxTaskTopics) {
  assert.equal(topic.tasks.length, 25, `Topic ${topic.id} must contain exactly 25 tasks`);
  assert.equal(new Set(topic.tasks.map(task => normalizeRandomTaskText(task.prompt))).size, 25, `Topic ${topic.id} must not disguise repeated prompts with a variant number`);
  assert.equal(new Set(topic.tasks.map(task => task.hint.trim())).size, 25, `Topic ${topic.id} must provide a task-specific hint`);
  assert.equal(new Set(topic.tasks.map(task => task.solution.replace(/\s+/g, ' ').trim().toLowerCase())).size, 25, `Topic ${topic.id} must not repeat reference SQL`);
}
const orderSensitiveRandomTasks = allRandomTasks.filter(task => task.orderMatters);
assert.equal(orderSensitiveRandomTasks.length, 91, 'Random tasks that explicitly request result order must preserve row order during validation');
assert.equal(orderSensitiveRandomTasks.filter(task => task.topic === 'joins').length, 1, 'Only the JOIN task that explicitly requests alphabetical city order must preserve row order');
assert.ok(orderSensitiveRandomTasks.every(task => /\bORDER\s+BY\b/i.test(task.solution)), 'Every random task with an explicit ordering requirement must define ORDER BY in its reference solution');
assert.ok(allRandomTasks.every(task => typeof task.orderMatters === 'boolean'), 'Every random task must declare whether output row order matters');
const sortingTopTasks = sandboxTaskTopics.find(topic => topic.id === 'sorting').tasks.slice(0, 5);
assert.deepEqual(sortingTopTasks.map(task => Number(task.solution.match(/\bLIMIT\s+(\d+)/i)?.[1])), [3,4,5,6,8], 'Top-order random variants must apply the exact row limit stated in each task');
assert.ok(sortingTopTasks.every(task => task.orderMatters), 'Top-order random tasks must validate the requested row order');
const normalizeStart = appSource.indexOf('function normalizeResult');
const normalizeEnd = appSource.indexOf('\nasync function runEditorQuery', normalizeStart);
const { normalizeResult: normalize, resultMatches } = new Function(appSource.slice(normalizeStart, normalizeEnd) + '; return { normalizeResult, resultMatches };')();
const orderedA = { rows: [{id:1},{id:2}], fields: [{name:'id'}] };
const orderedB = { rows: [{id:2},{id:1}], fields: [{name:'id'}] };
assert.equal(resultMatches(normalize(orderedA),normalize(orderedB)),true,'Equivalent unordered results must match despite a different row order');
assert.equal(resultMatches(normalize(orderedA),normalize(orderedB),true),false,'Ordering-sensitive results must reject a different row order');
const orderedTwoColumns = normalize({ rows: [{id:1,status:'delivered'},{id:2,status:'new'}], fields: [{name:'id'},{name:'status'}] });
const reorderedColumns = normalize({ rows: [{status:'delivered',id:1},{status:'new',id:2}], fields: [{name:'status'},{name:'id'}] });
assert.equal(resultMatches(orderedTwoColumns,reorderedColumns),true,'Equivalent results must match when selected columns are returned in a different order');
const duplicateRows = normalize({rows:[{id:1},{id:1},{id:2}],fields:[{name:'id'}]});
const missingDuplicate = normalize({rows:[{id:1},{id:2}],fields:[{name:'id'}]});
assert.equal(resultMatches(duplicateRows,missingDuplicate),false,'Result comparison must preserve duplicate row multiplicity');
assert.equal(resultMatches(normalize({rows:[{id:1}],fields:[{name:'id'}]}),normalize({rows:[{id:1}],fields:[{name:'id'},{name:'extra'}]})),false,'Result comparison must reject missing or extra output columns');
assert.equal(resultMatches(normalize({rows:[{id:1}],fields:[{name:'id'}]}),normalize({rows:[{id:2}],fields:[{name:'id'}]})),false,'Result comparison must reject a different value even when row counts match');
assert.equal(resultMatches(normalize({rows:[],fields:[{name:'id'},{name:'status'}]}),normalize({rows:[],fields:[{name:'status'},{name:'id'}]})),true,'Empty results must retain column names and compare independently of column order');
assert.deepEqual(normalize({rows:[{id:1}]}).columns,['id'],'Result normalization must fall back to row keys when the driver omits field metadata');
assert.equal(resultMatches(normalize({rows:[{payload:{b:2,a:1}}],fields:[{name:'payload'}]}),normalize({rows:[{payload:{a:1,b:2}}],fields:[{name:'payload'}]})),true,'JSON objects must compare independent of object key order');
const oneValue = value => normalize({rows:[{value}],fields:[{name:'value'}]});
assert.equal(resultMatches(oneValue(NaN),oneValue(null)),false,'NaN must not collapse to NULL during result comparison');
assert.equal(resultMatches(oneValue(Infinity),oneValue(-Infinity)),false,'Positive and negative infinity must remain distinct');
assert.equal(resultMatches(oneValue(1n),oneValue('1')),false,'BIGINT values must not collapse to text with the same characters');
assert.equal(resultMatches(oneValue(new Date('2026-01-01T00:00:00.000Z')),oneValue('2026-01-01T00:00:00.000Z')),false,'Date values must not collapse to ISO-formatted text');
assert.equal(resultMatches(normalize({rows:[{}],fields:[{name:'payload'}]}),normalize({rows:[{payload:{__missingColumn:true}}],fields:[{name:'payload'}]})),false,'A missing result field must not collide with a JSON object value');
assert.equal(modules.length, 25, 'Expected 25 ordered modules');
assert.ok(modules.every(module => module.lessons.length > 0), 'Every module must have lessons');
assert.ok(modules.every(module => module.lessons.every(lesson => lesson.title && lesson.body && lesson.example && lesson.note)), 'Every lesson must contain title, theory, example and note');
assert.ok(modules.every(module => module.lessons.every(lesson => lesson.simple === undefined || typeof lesson.simple === 'string')), 'Optional plain-language summaries must be valid when present');
assert.ok(modules.every(module => module.lessons.every(lesson => !lesson.walkthrough || (lesson.walkthrough.title && lesson.walkthrough.scenario && lesson.walkthrough.steps?.length >= 3 && lesson.walkthrough.result && lesson.walkthrough.pitfall))), 'Every retained worked scenario must be complete');
assert.equal(new Set(walkthroughLessons.map(lesson => lesson.walkthrough.title)).size, 42, 'Retained worked-scenario titles must be unique');
assert.ok(modules.every(module => module.lessons.every(lesson => Array.isArray(lesson.outcomes) && lesson.outcomes.length >= 2)), 'Every lesson must have lesson-specific outcomes');
assert.ok(modules.filter(module => ['foundations','relational','types','anatomy','ddl','inserts','select','where','sorting','expressions','aggregates','joins','subqueries','cte','setops','dml','constraints','windows','views','analytics','performance','advanced','security','workflow'].includes(module.id)).every(module => module.lessons.every(lesson => lesson.body.split(/\n\s*\n/).filter(Boolean).length >= 2)), 'Rewritten lesson explanations must be divided into readable paragraphs');
assert.ok(modules.filter(module => ['foundations','relational','types','anatomy','ddl','inserts','select','where','sorting','expressions','aggregates','joins','subqueries','cte','setops','dml','constraints','windows','views'].includes(module.id)).every(module => module.lessons.every(lesson => lesson.quiz.every(q => q.options.length === 4 && new Set(q.options).size === 4))), 'Rewritten lesson quiz options must be distinct and substantive');
assert.ok(modules.every(module => module.lessons.every(lesson => lesson.quiz.every(q => q.explanation && q.question && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length))), 'Every lesson quiz must have a valid answer and explanation');

const ddlModule = modules.find(module => module.id === 'ddl');
assert.ok(ddlModule.lessons.some(lesson => lesson.title === 'CHECK: проверка бизнес-правил' && lesson.body.includes('TRUE или NULL')), 'DDL must explain CHECK and UNKNOWN semantics');
assert.ok(ddlModule.lessons.some(lesson => lesson.title === 'Составные ограничения и составные внешние ключи'), 'DDL must explain composite constraints');
assert.ok(ddlModule.lessons.some(lesson => lesson.title === 'PostgreSQL: ограничения и блокировки при миграциях' && lesson.body.includes('NOT VALID') && lesson.body.includes('VALIDATE CONSTRAINT')), 'DDL must explain PostgreSQL-specific constraint validation and migration locks');
assert.equal(ddlModule.lessons.length, 8, 'DDL module must keep its eight focused lessons');
assert.deepEqual(ddlModule.lessons.flatMap(lesson => lesson.practiceIds || []).sort(), ['e61','e104','e105','e106','e107','e66','e108','e109'].sort(), 'Every DDL lesson must link exactly one dedicated practice task');
assert.ok(ddlModule.lessons.find(lesson => lesson.title === 'Составные ограничения и составные внешние ключи').example.includes('FOREIGN KEY (tenant_id, order_id)'), 'Composite-key lesson must demonstrate a genuinely composite foreign key');
assert.ok(ddlModule.lessons.find(lesson => lesson.title === 'PostgreSQL: ограничения и блокировки при миграциях').example.includes('source IS NOT NULL AND source <>'), 'Migration example must reject both NULL and empty source values');
assert.ok(exercises.filter(exercise => exercise.m === 'ddl').length === 8, 'DDL must have one distinct practical exercise per lesson');

const dateTimeModule = modules.find(module => module.id === 'datetime');
assert.equal(dateTimeModule.lessons.length, 7, 'Date/time stage must contain seven focused lessons');
assert.ok(dateTimeModule.lessons.some(lesson => lesson.title === 'Фильтрация по датам: полуоткрытые интервалы' && lesson.body.includes('BETWEEN')), 'Date/time stage must explain half-open timestamp ranges');
assert.ok(dateTimeModule.lessons.some(lesson => lesson.title === 'Часовые пояса и AT TIME ZONE'), 'Date/time stage must explain both AT TIME ZONE directions');
assert.ok(dateTimeModule.lessons.some(lesson => lesson.title === 'Временные метрики: длительность и SLA'), 'Date/time stage must include practical duration and SLA analysis');


const datetimeModule = modules.find(module => module.id === 'datetime');
assert.equal(datetimeModule.lessons.length, 7, 'Date/time module must contain seven lessons');
assert.ok(datetimeModule.lessons.every(lesson => (lesson.practiceIds || []).length > 0), 'Every date/time lesson must link to at least one relevant practice task');
assert.deepEqual(datetimeModule.lessons.flatMap(lesson => lesson.practiceIds || []).sort(), ['e72','e73','e74','e75','e76','e77','e78','e79'].sort(), 'Date/time lessons must link all eight dedicated practice tasks exactly once');
assert.ok(exercises.filter(exercise => exercise.m === 'datetime').every(exercise => exercise.quiz?.options?.length === 4 && exercise.quiz.explanation), 'Date/time practice tasks must include a concept check');
assert.ok(importedAssetVersions.every(version => version === buildVersion), 'Every imported local module must use the current cache version');


const windowModule = modules.find(module => module.id === 'windows');
assert.equal(windowModule.lessons.length, 10, 'Window-function module must include advanced value, distribution and filtering lessons');
assert.deepEqual(windowModule.lessons.flatMap(lesson => lesson.practiceIds || []).sort(), ['e35','e36','e39','e37','e38','e80','e81','e82','e91','e93','e94','e95','e100'].sort(), 'Window-function lessons must link all thirteen dedicated practice tasks exactly once');
const analyticsModule = modules.find(module => module.id === 'analytics');
assert.ok(analyticsModule.lessons.find(lesson => lesson.title === 'Зерно и определение метрики').example.includes('COUNT(*)') && !analyticsModule.lessons.find(lesson => lesson.title === 'Зерно и определение метрики').example.includes('COUNT(DISTINCT'), 'Metric example must use the known one-row-per-order grain');
assert.ok(analyticsModule.lessons.find(lesson => lesson.title === 'Воронка и условные этапы').body.includes('не строгую временную воронку'), 'Status snapshot must not be presented as a sequential funnel');
const dedupLesson = analyticsModule.lessons.find(lesson => lesson.title === 'Дедупликация и выбор последней записи');
assert.ok(dedupLesson.body.includes('Не используй PARTITION BY order_id в таблице order_events') && !dedupLesson.example.includes('order_events'), 'Snapshot deduplication must not discard legitimate order event history');
assert.deepEqual(dedupLesson.exampleResult.rows, [[101,2,'2026-01-01 10:00:00','paid',1000],[102,4,'2026-01-01 09:30:00','paid',2000],[103,5,'2026-01-01 11:00:00','new',1500]], 'Deduplication must keep the latest deterministic version per business key');
assert.deepEqual(analyticsModule.lessons.find(lesson => lesson.title === 'Качество данных и проверки').exampleResult.rows, [[19,12,7]], 'Join-grain check must expose row multiplication from order items');
assert.ok(analyticsModule.lessons.find(lesson => lesson.title === 'Медиана и перцентили').example.includes('event_times') && !analyticsModule.lessons.find(lesson => lesson.title === 'Медиана и перцентили').example.includes('JOIN order_events delivered'), 'Delivery percentile calculation must pre-aggregate event types to one row per order');
assert.deepEqual(analyticsModule.lessons.find(lesson => lesson.title === 'Медиана и перцентили').exampleResult.rows, [[874,'47.89','97.26','144.00','192.00']], 'Delivery stage averages and percentiles must be computed once per order');

assert.equal(analyticsModule.lessons.length, 13, 'Analytics module must include period comparisons, conversion and combined-query workflow');
assert.deepEqual(analyticsModule.lessons.find(lesson => lesson.title === 'Когортный анализ').exampleResult.rows, [['2023-01-01',7],['2023-02-01',8],['2023-03-01',5]], 'Historical cohort example must show separate first-quarter 2023 cohort sizes');
assert.deepEqual(analyticsModule.lessons.find(lesson => lesson.title === 'Retention: когортное удержание').exampleResult.rows, [['2023-01-01',0,7,7,'100.00'],['2023-01-01',1,7,4,'57.14'],['2023-01-01',2,7,4,'57.14'],['2023-02-01',0,8,8,'100.00'],['2023-02-01',1,8,5,'62.50'],['2023-02-01',2,8,4,'50.00'],['2023-03-01',0,5,5,'100.00'],['2023-03-01',1,5,4,'80.00'],['2023-03-01',2,5,2,'40.00']], 'Historical retention must compare unique active customers against the fixed original cohort size');
const funnelLesson = analyticsModule.lessons.find(lesson => lesson.title === 'Воронка и условные этапы');
assert.ok(funnelLesson.example.includes("e.event_at > c.created_at") && funnelLesson.example.includes("e.event_at > s.shipped_at") && funnelLesson.example.includes("INTERVAL '7 days'"), 'Strict order funnel must enforce event sequence and a fixed conversion window');
assert.deepEqual(funnelLesson.exampleResult.rows, [[5,3,1,'60.00','33.33']], 'Strict funnel must reject out-of-order and late events');
const combinedReportLesson = analyticsModule.lessons.find(lesson => lesson.title === 'Составной аналитический запрос: от фактов до отчёта');
assert.ok(combinedReportLesson.body.includes('город магазина (stores.city)') && combinedReportLesson.body.includes('ROW_NUMBER'), 'Combined report must define its city dimension and deterministic Top-N policy');
assert.ok(combinedReportLesson.example.includes('ORDER BY city, revenue DESC, customer_id'), 'Final report must sort by the displayed ranking metric and a stable key');
assert.deepEqual(combinedReportLesson.exampleResult.rows, [['Казань','Алексей',1,1800…16021 tokens truncated…ined = await db.query("SELECT s.store_id, COUNT(o.order_id)::int AS order_count, COALESCE(SUM(o.total_amount),0)::numeric AS revenue FROM stores s LEFT JOIN orders o ON o.store_id = s.store_id GROUP BY s.store_id ORDER BY s.store_id");
  const storeMetricsPreAggregated = await db.query("WITH order_metrics AS (SELECT store_id, COUNT(*)::int AS order_count, SUM(total_amount) AS revenue FROM orders GROUP BY store_id) SELECT s.store_id, COALESCE(m.order_count,0)::int AS order_count, COALESCE(m.revenue,0)::numeric AS revenue FROM stores s LEFT JOIN order_metrics m ON m.store_id = s.store_id ORDER BY s.store_id");
  assert.equal(resultMatches(normalize(storeMetricsJoined,true),normalize(storeMetricsPreAggregated,true),true),true,'LEFT JOIN aggregation and pre-aggregation must match at store grain, including stores without orders');
  const correlatedCounts = await db.query("SELECT c.customer_id, (SELECT COUNT(*)::int FROM orders o WHERE o.customer_id = c.customer_id) AS order_count FROM customers c ORDER BY c.customer_id");
  const joinedCounts = await db.query("SELECT c.customer_id, COUNT(o.order_id)::int AS order_count FROM customers c LEFT JOIN orders o ON o.customer_id = c.customer_id GROUP BY c.customer_id ORDER BY c.customer_id");
  assert.equal(resultMatches(normalize(correlatedCounts,true),normalize(joinedCounts,true),true),true,'A correlated scalar subquery and LEFT JOIN aggregation must match for customers with and without orders');
  const customersWithoutOrdersExcept = await db.query("SELECT customer_id FROM customers EXCEPT SELECT customer_id FROM orders ORDER BY customer_id");
  const customersWithoutOrdersNotExists = await db.query("SELECT c.customer_id FROM customers c WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id) ORDER BY c.customer_id");
  assert.equal(resultMatches(normalize(customersWithoutOrdersExcept,true),normalize(customersWithoutOrdersNotExists,true),true),true,'EXCEPT and NOT EXISTS must match for a set-valued customer exclusion');
  const customersWithOrdersIntersect = await db.query("SELECT customer_id FROM customers INTERSECT SELECT customer_id FROM orders ORDER BY customer_id");
  const customersWithOrdersExists = await db.query("SELECT DISTINCT c.customer_id FROM customers c WHERE EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id) ORDER BY c.customer_id");
  assert.equal(resultMatches(normalize(customersWithOrdersIntersect,true),normalize(customersWithOrdersExists,true),true),true,'INTERSECT and EXISTS with DISTINCT must match for customers with orders');
  const groupedSets = await db.query("SELECT CASE WHEN GROUPING(store_id) = 1 THEN 'all' ELSE 'store' END AS grouping_level, store_id, COUNT(*)::int AS order_count, SUM(total_amount)::numeric AS revenue FROM orders GROUP BY GROUPING SETS ((store_id), ()) ORDER BY grouping_level, store_id NULLS LAST");
  const groupedUnion = await db.query("SELECT 'store'::text AS grouping_level, store_id, COUNT(*)::int AS order_count, SUM(total_amount)::numeric AS revenue FROM orders GROUP BY store_id UNION ALL SELECT 'all'::text AS grouping_level, NULL::bigint AS store_id, COUNT(*)::int AS order_count, SUM(total_amount)::numeric AS revenue FROM orders ORDER BY grouping_level, store_id NULLS LAST");
  assert.equal(resultMatches(normalize(groupedSets,true),normalize(groupedUnion,true),true),true,'GROUPING SETS and an explicit UNION ALL of store totals and grand total must match');
  const runningRows = await db.query("SELECT created_at, order_id, SUM(total_amount) OVER (ORDER BY created_at, order_id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running_total FROM orders ORDER BY created_at, order_id");
  const runningRange = await db.query("SELECT created_at, order_id, SUM(total_amount) OVER (ORDER BY created_at RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running_total FROM orders ORDER BY created_at, order_id");
  assert.equal(resultMatches(normalize(runningRows,true),normalize(runningRange,true),true),false,'ROWS and RANGE frames must remain distinct when multiple orders share a date');

  const itemRevenue = await db.query("SELECT SUM(unit_price) AS revenue FROM order_items");
  const distinctItemRevenue = await db.query("SELECT SUM(DISTINCT unit_price) AS revenue FROM order_items");
  assert.equal(resultMatches(normalize(itemRevenue),normalize(distinctItemRevenue)),false,'SUM(DISTINCT price) must not be accepted as equivalent to summing every order item');
  const tables = await db.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'");
  assert.equal(tables.rows.length, schema.length, 'Seed database table count must match the schema catalog');
  assert.equal(schema.filter(table => !['analytics','product'].includes(table.dataset)).length, 9, 'The compact beginner dataset must remain a separate nine-table schema');
  assert.equal(schema.filter(table => table.dataset === 'analytics').length, 4, 'The historical analytics dataset must contain four explicitly grouped tables');
  assert.equal(schema.filter(table => table.dataset === 'product').length, 1, 'Product Analytics must use a separate event table');
  const productEventStats = await db.query(`SELECT COUNT(*)::int AS events,
      COUNT(DISTINCT customer_id)::int AS customers,
      COUNT(DISTINCT session_id)::int AS sessions,
      COUNT(DISTINCT product_id)::int AS products
    FROM product_events`);
  assert.deepEqual(productEventStats.rows[0], { events: productEventStats.rows[0].events, customers: 48, sessions: 576, products: 7 }, 'Product analytics seed must include 48 customers, 576 sessions, and seven products');
  const productStages = await db.query(`SELECT
      COUNT(DISTINCT session_id) FILTER (WHERE event_type='page_view')::int AS page_view,
      COUNT(DISTINCT session_id) FILTER (WHERE event_type='product_view')::int AS product_view,
      COUNT(DISTINCT session_id) FILTER (WHERE event_type='add_to_cart')::int AS add_to_cart,
      COUNT(DISTINCT session_id) FILTER (WHERE event_type='checkout_started')::int AS checkout_started,
      COUNT(DISTINCT session_id) FILTER (WHERE event_type='purchase')::int AS purchase
    FROM product_events`);
  const funnel = productStages.rows[0];
  assert.ok(funnel.page_view >= funnel.product_view && funnel.product_view >= funnel.add_to_cart && funnel.add_to_cart >= funnel.checkout_started && funnel.checkout_started >= funnel.purchase && funnel.purchase > 0, 'Product events must preserve a realistic non-increasing session funnel');
  const sessionSequence = await db.query(`SELECT COUNT(*)::int AS invalid_sessions
    FROM (
      SELECT session_id,
        MIN(event_at) FILTER (WHERE event_type='page_view') AS page_view_at,
        MIN(event_at) FILTER (WHERE event_type='product_view') AS product_view_at,
        MIN(event_at) FILTER (WHERE event_type='add_to_cart') AS add_to_cart_at,
        MIN(event_at) FILTER (WHERE event_type='checkout_started') AS checkout_at,
        MIN(event_at) FILTER (WHERE event_type='purchase') AS purchase_at
      FROM product_events GROUP BY session_id
    ) stages
    WHERE page_view_at IS NULL
       OR (product_view_at IS NOT NULL AND product_view_at < page_view_at)
       OR (add_to_cart_at IS NOT NULL AND (product_view_at IS NULL OR add_to_cart_at < product_view_at))
       OR (checkout_at IS NOT NULL AND (add_to_cart_at IS NULL OR checkout_at < add_to_cart_at))
       OR (purchase_at IS NOT NULL AND (checkout_at IS NULL OR purchase_at < checkout_at))`);
  assert.equal(sessionSequence.rows[0].invalid_sessions,0,'Every product session must preserve the intended event order');
  const starterOrderCount = await db.query("SELECT COUNT(*)::int AS count FROM orders");
  assert.equal(starterOrderCount.rows[0].count, 12, 'The beginner orders fixture must remain unchanged when historical data is added');
  const analyticsCustomers = await db.query("SELECT COUNT(*)::int AS customers FROM analytics_customers");
  assert.equal(analyticsCustomers.rows[0].customers, 48, 'Historical analytics seed must contain 48 deterministic customers');
  const analyticsStats = await db.query(`SELECT COUNT(*)::int AS orders,
    COUNT(DISTINCT customer_id)::int AS purchasing_customers,
    COUNT(DISTINCT DATE_TRUNC('month', created_at))::int AS active_months,
    MIN(created_at)::date::text AS first_order,
    MAX(created_at)::date::text AS last_order,
    COUNT(*) FILTER (WHERE status = 'cancelled')::int AS cancelled_orders,
    COUNT(*) FILTER (WHERE status = 'refunded')::int AS refunded_orders,
    COUNT(*) FILTER (WHERE refund_amount > 0 AND refund_amount < total_amount)::int AS partial_refunds
    FROM analytics_orders`);
  const analytics = analyticsStats.rows[0];
  assert.ok(analytics.orders >= 700, 'Historical analytics seed must contain enough orders for repeat-purchase analysis');
  assert.equal(analytics.purchasing_customers, 48, 'Every seeded analytics customer must have at least one order');
  assert.equal(analytics.active_months, 36, 'Historical analytics orders must cover all 36 months from 2023 through 2025');
  assert.ok(analytics.first_order.startsWith('2023-01') && analytics.last_order.startsWith('2025-12'), 'Historical analytics orders must span January 2023 through December 2025');
  assert.ok(analytics.cancelled_orders > 0 && analytics.refunded_orders > 0 && analytics.partial_refunds > 0, 'Historical data must include cancelled orders, full refunds and partial refunds');
  const repeatBuyers = await db.query("SELECT COUNT(*)::int AS customers FROM (SELECT customer_id FROM analytics_orders GROUP BY customer_id HAVING COUNT(*) > 1) repeated");
  assert.equal(repeatBuyers.rows[0].customers, 48, 'The historical dataset must support repeat-purchase analysis for every customer');
  const itemConsistency = await db.query(`SELECT COUNT(*) FILTER (WHERE ABS(o.total_amount - COALESCE(i.item_total,0)) > 0.01)::int AS mismatches
    FROM analytics_orders o
    LEFT JOIN (SELECT order_id, SUM(quantity * unit_price) AS item_total FROM analytics_order_items GROUP BY order_id) i USING (order_id)`);
  assert.equal(itemConsistency.rows[0].mismatches, 0, 'Historical order totals must equal their item-level totals before refunds');
  const eventCoverage = await db.query("SELECT COUNT(DISTINCT event_type)::int AS event_types, COUNT(DISTINCT order_id)::int AS orders_with_events FROM analytics_order_events");
  assert.ok(eventCoverage.rows[0].event_types >= 5 && eventCoverage.rows[0].orders_with_events === analytics.orders, 'Every historical order must have a lifecycle event and the event log must include at least five event types');
  const monthlyRevenue = await db.query("SELECT DATE_TRUNC('month', created_at)::date AS month, COUNT(*)::int AS order_count, SUM(total_amount - refund_amount)::numeric AS net_revenue FROM analytics_orders WHERE status IN ('delivered','shipped','refunded') GROUP BY 1 ORDER BY 1");
  assert.equal(monthlyRevenue.rows.length, 36, 'Historical monthly revenue query must return all 36 calendar months');
  const customerCohorts = await db.query("SELECT DATE_TRUNC('month', first_order)::date AS cohort_month, COUNT(*)::int AS cohort_size FROM (SELECT customer_id, MIN(created_at) AS first_order FROM analytics_orders GROUP BY customer_id) cohorts GROUP BY 1 ORDER BY 1");
  assert.ok(customerCohorts.rows.length >= 10, 'Historical customer activity must span enough acquisition cohorts');
  const deliveryDurations = await db.query(`WITH milestones AS (
    SELECT order_id,
      MIN(event_at) FILTER (WHERE event_type = 'created') AS created_at,
      MIN(event_at) FILTER (WHERE event_type = 'shipped') AS shipped_at,
      MIN(event_at) FILTER (WHERE event_type = 'delivered') AS delivered_at
    FROM analytics_order_events GROUP BY order_id
  )
  SELECT COUNT(*)::int AS delivered_orders,
    COUNT(*) FILTER (WHERE created_at < shipped_at AND shipped_at < delivered_at)::int AS ordered_transitions,
    COUNT(DISTINCT EXTRACT(EPOCH FROM shipped_at - created_at))::int AS distinct_ship_delays,
    COUNT(DISTINCT EXTRACT(EPOCH FROM delivered_at - shipped_at))::int AS distinct_delivery_delays,
    ROUND(AVG(EXTRACT(EPOCH FROM shipped_at - created_at) / 3600.0)::numeric,2)::text AS avg_create_to_ship_hours,
    ROUND(AVG(EXTRACT(EPOCH FROM delivered_at - shipped_at) / 3600.0)::numeric,2)::text AS avg_ship_to_delivery_hours,
    percentile_cont(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM delivered_at - created_at) / 3600.0)::numeric(10,2)::text AS median_total_hours,
    percentile_cont(0.9) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM delivered_at - created_at) / 3600.0)::numeric(10,2)::text AS p90_total_hours
  FROM milestones
  WHERE created_at IS NOT NULL AND shipped_at IS NOT NULL AND delivered_at IS NOT NULL`);
  const delivery = deliveryDurations.rows[0];
  assert.equal(delivery.delivered_orders, 874, 'Historical lifecycle fixture must contain 874 fully delivered orders');
  assert.equal(delivery.ordered_transitions, delivery.delivered_orders, 'Every delivered order must follow created → shipped → delivered chronology');
  assert.ok(delivery.distinct_ship_delays > 1 && delivery.distinct_delivery_delays > 1, 'Historical stage durations must vary instead of collapsing to a single artificial value');
  assert.equal(delivery.avg_create_to_ship_hours, '47.89', 'Average create-to-ship time must match the deterministic historical fixture');
  assert.equal(delivery.avg_ship_to_delivery_hours, '97.26', 'Average ship-to-delivery time must match the deterministic historical fixture');
  assert.equal(delivery.median_total_hours, '144.00', 'Median total delivery time must match the deterministic historical fixture');
  assert.equal(delivery.p90_total_hours, '192.00', 'P90 total delivery time must match the deterministic historical fixture');

  const projectResults = new Map();
  for (const project of projects) {
    for (const task of project.tasks) {
      const result = await db.query(task.solution);
      assert.ok(result && Array.isArray(result.rows) && Array.isArray(result.fields), `Project task ${task.id} must execute and return a result set`);
      assert.ok(result.fields.length > 0, `Project task ${task.id} must return at least one output column`);
      projectResults.set(task.id, result);
    }
  }

  const repeatBuyerTask = projects.find(project => project.id === 'ecommerce').tasks.find(task => task.id === 'ecommerce-repeat-customers');
  const repeatBuyerRows = projectResults.get(repeatBuyerTask.id).rows;
  const directRepeatBuyerRows = await db.query(`WITH customer_purchases AS (
    SELECT c.acquisition_channel, c.customer_id, COUNT(*)::int AS purchases
    FROM analytics_customers c
    JOIN analytics_orders o USING (customer_id)
    WHERE o.status IN ('delivered','shipped')
    GROUP BY c.acquisition_channel, c.customer_id
  )
  SELECT acquisition_channel,
         COUNT(*)::int AS customers,
         COUNT(*) FILTER (WHERE purchases > 1)::int AS repeat_customers,
         ROUND(100.0 * COUNT(*) FILTER (WHERE purchases > 1) / NULLIF(COUNT(*),0),2)::numeric(6,2) AS repeat_customer_pct
  FROM customer_purchases
  GROUP BY acquisition_channel
  ORDER BY acquisition_channel`);
  assert.deepEqual(repeatBuyerRows, directRepeatBuyerRows.rows, 'E-commerce repeat-purchase metrics must use only customers with qualifying purchases in both numerator and denominator');

  await db.exec('BEGIN;');
  try {
    await db.exec(`INSERT INTO analytics_customers(customer_id,registered_at,city,segment,acquisition_channel)
      VALUES (199999, DATE '2025-12-01', 'Тестовый город', 'test', 'no-orders');`);
    const noBuyerResults = await db.query(repeatBuyerTask.solution);
    const noBuyerChannel = noBuyerResults.rows.find(row => row.acquisition_channel === 'no-orders');
    assert.deepEqual(noBuyerChannel, { acquisition_channel: 'no-orders', customers: 0, repeat_customers: 0, repeat_customer_pct: null }, 'A channel with no qualifying purchases must not count its customer in the buyer denominator');
  } finally {
    await db.exec('ROLLBACK;');
  }

  const deliveryCancellationTask = projects.find(project => project.id === 'delivery').tasks.find(task => task.id === 'delivery-cancellations-by-channel');
  const deliveryCancellationRows = projectResults.get(deliveryCancellationTask.id).rows;
  const directDeliveryCancellationRows = await db.query(`SELECT s.store_name, o.sales_channel,
         COUNT(*)::int AS total_orders,
         COUNT(*) FILTER (WHERE o.status = 'cancelled')::int AS cancelled_orders,
         ROUND(100.0 * COUNT(*) FILTER (WHERE o.status = 'cancelled') / COUNT(*),2)::numeric(6,2) AS cancellation_pct
  FROM analytics_orders o
  JOIN stores s USING (store_id)
  GROUP BY s.store_id, s.store_name, o.sales_channel
  ORDER BY s.store_name, o.sales_channel`);
  assert.deepEqual(deliveryCancellationRows, directDeliveryCancellationRows.rows, 'Delivery cancellations must be comparable by store and sales channel without changing order grain');
  assert.equal(deliveryCancellationRows.reduce((sum,row) => sum + row.total_orders,0), analytics.orders, 'Store/channel cancellation groups must cover every historical order exactly once');
  assert.equal(deliveryCancellationRows.reduce((sum,row) => sum + row.cancelled_orders,0), analytics.cancelled_orders, 'Store/channel cancellation groups must preserve the full cancelled-order count');

  const productFunnelTask = projects.find(project => project.id === 'product').tasks.find(task => task.id === 'product-session-funnel');
  const productFunnelBefore = projectResults.get(productFunnelTask.id).rows[0];
  await db.exec('BEGIN;');
  try {
    await db.exec(`INSERT INTO product_events(event_id,customer_id,session_id,event_type,product_id,event_at) VALUES
      (99999991,1001,9999999,'page_view',1,'2025-12-01 10:00:00'),
      (99999992,1001,9999999,'product_view',1,'2025-12-01 09:59:00'),
      (99999993,1001,9999999,'add_to_cart',1,'2025-12-01 10:01:00'),
      (99999994,1001,9999999,'checkout_started',1,'2025-12-01 10:02:00'),
      (99999995,1001,9999999,'purchase',1,'2025-12-01 10:03:00');`);
    const productFunnelAfter = (await db.query(productFunnelTask.solution)).rows[0];
    assert.equal(productFunnelAfter.sessions, productFunnelBefore.sessions + 1, 'A newly observed malformed session must be included in the total session count');
    assert.equal(productFunnelAfter.page_view_sessions, productFunnelBefore.page_view_sessions + 1, 'The malformed session must still count at its first event');
    for (const field of ['product_view_sessions','cart_sessions','checkout_sessions','purchase_sessions']) {
      assert.equal(productFunnelAfter[field], productFunnelBefore[field], `An out-of-order funnel event must not increase ${field}`);
    }
  } finally {
    await db.exec('ROLLBACK;');
  }

  const employeeSchema = await db.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'orders' ORDER BY ordinal_position");
  assert.ok(employeeSchema.rows.some(row => row.column_name === 'employee_id'), 'The generic public dataset must use employee_id');

  const historicalProductSevenBefore = await db.query("SELECT COUNT(*)::int AS count FROM analytics_order_items WHERE product_id = 7");
  const productEventSevenBefore = await db.query("SELECT COUNT(*)::int AS count FROM product_events WHERE product_id = 7");
  assert.ok(historicalProductSevenBefore.rows[0].count > 0, 'Historical order items must retain product 7 snapshot references');
  assert.ok(productEventSevenBefore.rows[0].count > 0, 'Historical product events must retain product 7 snapshot references');
  await db.exec('BEGIN;');
  try {
    await db.exec("DELETE FROM products WHERE product_id = 7;");
    const historicalProductSevenAfter = await db.query("SELECT COUNT(*)::int AS count FROM analytics_order_items WHERE product_id = 7");
    const productEventSevenAfter = await db.query("SELECT COUNT(*)::int AS count FROM product_events WHERE product_id = 7");
    assert.equal(
      historicalProductSevenAfter.rows[0].count,
      historicalProductSevenBefore.rows[0].count,
      'Deleting a starter catalog product must not remove or block historical order-item facts'
    );
    assert.equal(
      productEventSevenAfter.rows[0].count,
      productEventSevenBefore.rows[0].count,
      'Deleting a starter catalog product must not remove or block historical product event facts'
    );
  } finally {
    await db.exec('ROLLBACK;');
  }

  let checked = 0;
  let randomChecked = 0;
  for (const exercise of exercises) {
    if (exercise.mode === 'mutation') {
      await db.exec('BEGIN;');
      try {
        const executionResult = exercise.id === 'e112' ? await db.query(exercise.solution) : await db.exec(exercise.solution);
        const observed = await db.query(exercise.checkQuery);
        assert.ok(observed.rows.length > 0, `Mutation exercise ${exercise.id} did not produce a checkable state`);
        if (exercise.id === 'e61') {
          assert.deepEqual(observed.rows, [
            { column_name: 'category_id', data_type: 'integer', is_nullable: 'NO', is_primary_key: true },
            { column_name: 'category_name', data_type: 'text', is_nullable: 'NO', is_primary_key: false }
          ], 'Table-creation task must verify both NOT NULL and the primary key');
        } else if (exercise.id === 'e62') {
          assert.deepEqual(observed.rows.map(row => [row.product_id, row.product_name, row.category, Number(row.price)]), [[99, 'Sample item', 'Accessories', 450]], 'INSERT task must verify the exact inserted product');
        } else if (exercise.id === 'e63') {
          assert.deepEqual(observed.rows.map(row => [row.product_id, Number(row.price)]), [[1, 2750]], 'UPDATE task must verify the exact 10% price increase');
        } else if (exercise.id === 'e64') {
          assert.equal(Number(observed.rows[0].remaining_rows), 0, 'DELETE task must verify that the target row is absent');
        } else if (exercise.id === 'e65') {
          assert.deepEqual(observed.rows.map(row => [row.product_id, row.product_name, row.category, Number(row.price)]), [[1, 'Coffee machine', 'Equipment', 2750]], 'UPSERT task must verify the final row values');
        } else if (exercise.id === 'e104') {
          assert.deepEqual(observed.rows.map(row => row.contype).sort(), ['f','n','n','n','p','u'], 'Integrity task must verify primary, unique, foreign-key and three NOT NULL constraints');
        } else if (exercise.id === 'e105') {
          assert.deepEqual(observed.rows.map(row => [row.column_name,row.data_type,row.is_nullable]), [['client_id','integer','NO'],['full_name','text','YES'],['email','text','NO']], 'ALTER TABLE task must verify the final column names and nullability');
        } else if (exercise.id === 'e106') {
          assert.deepEqual(observed.rows, [{ticket_id:1,status:'new'},{ticket_id:2,status:'new'}], 'Identity/default task must verify generated IDs and default values');
        } else if (exercise.id === 'e107') {
          assert.deepEqual(observed.rows.map(row => [Number(row.base_table_count),Number(row.view_count),Number(row.orders_count),Number(row.total_amount)]), [[1,1,2,300]], 'Schema/view task must verify both objects and the view result');
        } else if (exercise.id === 'e108') {
          assert.equal(observed.rows.length,1,'Composite foreign-key task must create one FK');
          assert.ok(observed.rows[0].definition.includes('FOREIGN KEY (tenant_id, order_id)') && observed.rows[0].definition.includes('REFERENCES practice_order_headers(tenant_id, order_id)'), 'Composite FK must reference the matching parent key pair');
        } else if (exercise.id === 'e109') {
          assert.equal(observed.rows.length,1,'Migration task must leave one validated constraint');
          assert.equal(observed.rows[0].convalidated,true,'Migration task must validate historical rows');
          assert.equal(Number(observed.rows[0].invalid_rows),0,'Migration task must leave no NULL or empty source values');
          assert.ok(observed.rows[0].definition.includes('source IS NOT NULL') && observed.rows[0].definition.includes("source <> ''"),'Migration CHECK must reject both NULL and empty values');
        } else if (exercise.id === 'e66') {
          assert.ok(observed.rows.length >= 2, 'Constraint task must create both a primary key and a CHECK constraint');
          assert.ok(observed.rows.some(row => row.definition.includes('PRIMARY KEY')));
          assert.ok(observed.rows.some(row => row.definition.includes('CHECK') && row.definition.includes('>=') && row.definition.includes('<=')), 'CHECK constraint must enforce both range boundaries');
        } else if (exercise.id === 'e67') {
          assert.deepEqual(observed.rows.map(row => [row.product_id, row.product_name, Number(row.price)]), [[1, 'Кофемашина', 2500], [3, 'Чайник', 1500]], 'INSERT ... SELECT task must copy exactly the products in the requested category');
        } else if (exercise.id === 'e110') {
          assert.deepEqual(observed.rows, [{import_id:1,status:'queued',source:'manual'}], 'DEFAULT/RETURNING task must verify the generated ID and default status');
        } else if (exercise.id === 'e111') {
          assert.deepEqual(observed.rows.map(row => [row.product_id,row.product_name,row.category,Number(row.price)]), [[201,'Desk lamp','Home',1200],[202,'Notebook','Office',150]], 'Multi-row INSERT task must verify both inserted products and all values');
        } else if (exercise.id === 'e112') {
          assert.deepEqual(executionResult.rows, [{customer_id:9,customer_name:'Екатерина',city:'Krakow'}], 'UPDATE ... RETURNING must return the exact row and its new values');
          assert.deepEqual(observed.rows, [{customer_id:9,customer_name:'Екатерина',city:'Krakow'}], 'RETURNING task must leave only the selected customer updated');
        } else if (exercise.id === 'e113') {
          assert.deepEqual(observed.rows, [{product_id:1,product_name:'Coffee beans',quantity:12},{product_id:2,product_name:'Tea',quantity:20},{product_id:3,product_name:'Mug',quantity:5}], 'MERGE task must update the matching row, preserve unmatched target rows and insert the new source row');
        } else if (exercise.id === 'e115') {
          assert.deepEqual(observed.rows, [{task_id:201,project_id:2}], 'ON DELETE CASCADE must remove only children of the deleted parent');
        } else if (exercise.id === 'e116') {
          assert.deepEqual(observed.rows, [{row_count:6,total_amount:10740}], 'VIEW task must expose only delivered orders and their exact total');
        } else if (exercise.id === 'e117') {
          assert.deepEqual(observed.rows, [{delivered_revenue:10840}], 'Materialized view task must show refreshed revenue after the source update');
        } else if (exercise.id === 'e118') {
          assert.deepEqual(observed.rows, [{taxed_amount:120}], 'SQL function task must return the correct tax-inclusive amount');
        } else if (exercise.id === 'e119') {
          assert.deepEqual(observed.rows, [{customer_name:'Updated name',timestamp_updated:true}], 'BEFORE UPDATE trigger must replace updated_at before the row is stored');
        } else if (exercise.id === 'e120') {
          assert.deepEqual(observed.rows, [{large_label:'large',regular_label:'regular'}], 'PL/pgSQL IF function must return the correct label in both branches');
        } else if (exercise.id === 'e121') {
          assert.deepEqual(observed.rows, [{row_count:1,retained_name:'Existing'}], 'EXCEPTION block must catch unique_violation without replacing the original row');
        } else if (exercise.id === 'e122') {
          assert.deepEqual(observed.rows, [{definition_ok:true}], 'Composite index must preserve key order and INCLUDE column');
        } else if (exercise.id === 'e123') {
          assert.deepEqual(observed.rows, [{predicate_ok:true}], 'Partial index must preserve the requested WHERE predicate');
        } else if (exercise.id === 'e124') {
          assert.deepEqual(observed.rows, [{stats_count:1}], 'CREATE STATISTICS must register the extended statistics object');
        } else if (exercise.id === 'e126') {
          assert.deepEqual(observed.rows, [{event_id:1,partition_name:'practice_events_2026_01'},{event_id:2,partition_name:'practice_events_2026_02'}], 'Range partitioning must route each event into the matching month partition');
        } else if (exercise.id === 'e127') {
          assert.deepEqual(observed.rows, [{match_count:2,first_id:1,last_id:3,index_count:1}], 'Full-text search must find only matching documents and create the GIN index');
        } else if (exercise.id === 'e129') {
          assert.deepEqual(observed.rows, [{result_count:6,first_order_id:101,last_order_id:111}], 'Parameterized SQL function must return only delivered orders for the supplied value');
        } else if (exercise.id === 'e130') {
          assert.deepEqual(observed.rows, [{delivered_count:2}], 'Dynamic SQL must quote the approved identifier and bind the status value safely');
        } else if (exercise.id === 'e68') {
          assert.equal(observed.rows.length, 1, 'Index task must create the requested index');
          assert.match(observed.rows[0].indexdef, /\(status\)/i, 'Index task must index the status column');
        }
      } finally {
        await db.exec('ROLLBACK;');
      }
    } else if (exercise.mode === 'transaction') {
      const isolated = new PGlite();
      try {
        await isolated.exec(seedSQL);
        for (const pattern of exercise.requiredPatterns || []) {
          assert.ok(new RegExp(pattern, 'i').test(exercise.solution), `Transaction exercise ${exercise.id} is missing a required transaction command`);
        }
        if (exercise.id === 'e69') {
          assert.equal((exercise.solution.match(/\bUPDATE\b/gi) || []).length, 2, 'Money transfer must contain both debit and credit updates');
        } else if (exercise.id === 'e114') {
          assert.ok(exercise.solution.indexOf('INSERT INTO practice_child') < exercise.solution.indexOf('INSERT INTO practice_parent'), 'Deferred foreign-key task must insert the child before its parent');
        }
        await isolated.exec(exercise.solution);
        const observed = await isolated.query(exercise.checkQuery);
        assert.ok(observed.rows.length > 0, `Transaction exercise ${exercise.id} did not produce a checkable state`);
        for (const [column, expectedValue] of Object.entries(exercise.expectedCheck || {})) {
          assert.equal(observed.rows[0][column], expectedValue, `Transaction exercise ${exercise.id} failed final-state assertion: ${column}`);
        }
      } finally {
        await isolated.close();
      }
    } else {
      const result = await db.query(exercise.solution);
      assert.ok(result && Array.isArray(result.rows), `Exercise ${exercise.id} did not return a query result`);
    }
    checked++;
  }

  const e128Task = exercises.find(exercise => exercise.id === 'e128');
  assert.ok(e128Task && e128Task.mode === 'select', 'Schema-inspection task must be a read-only SELECT');
  const e128Result = await db.query(e128Task.solution);
  assert.deepEqual(e128Result.rows.map(row => [row.column_name, row.data_type]), [['order_id','bigint'],['store_id','bigint'],['employee_id','bigint'],['customer_id','bigint'],['status','text'],['total_amount','numeric'],['created_at','date']], 'information_schema task must return the real orders column names and types in ordinal order');

  // Analytical exercises must return the intended metrics, not merely execute.
  const runSelectExercise = async id => {
    const task = exercises.find(item => item.id === id);
    assert.ok(task && task.mode === 'select', `Analytical exercise ${id} must exist as a SELECT task`);
    return db.query(task.solution);
  };

  const e89Result = await runSelectExercise('e89');
  const e89Oracle = await db.query(`
    WITH store_revenue AS (
      SELECT s.store_id, s.store_name, s.city,
             (SELECT SUM(o.total_amount) FROM orders o WHERE o.store_id = s.store_id) AS revenue
      FROM stores s
      WHERE EXISTS (SELECT 1 FROM orders o WHERE o.store_id = s.store_id)
    )
    SELECT store_name, city, revenue,
           ROUND(100.0 * revenue / NULLIF((
             SELECT SUM(o.total_amount)
             FROM stores city_store
             JOIN orders o ON o.store_id = city_store.store_id
             WHERE city_store.city = store_revenue.city
           ), 0), 2) AS city_share_pct,
           ROUND(100.0 * revenue / NULLIF((SELECT SUM(total_amount) FROM orders), 0), 2) AS total_share_pct
    FROM store_revenue
    ORDER BY city, store_name
  `);
  assert.deepEqual(e89Result.rows, e89Oracle.rows, 'e89 city and global revenue shares must match independent correlated totals');

  const e90Result = await runSelectExercise('e90');
  assert.deepEqual(
    e90Result.rows.map(row => [
      (row.month_start instanceof Date ? row.month_start.toISOString().slice(0, 10) : String(row.month_start).slice(0, 10)),
      Number(row.revenue),
      row.previous_revenue === null ? null : Number(row.previous_revenue),
      row.growth_pct === null ? null : Number(row.growth_pct)
    ]),
    [
      ['2026-01-01', 1000, null, null],
      ['2026-02-01', 1250, 1000, 25],
      ['2026-03-01', 1000, 1250, -20]
    ],
    'e90 must compare each month with the preceding month and leave the first comparison undefined'
  );

  const e92Result = await runSelectExercise('e92');
  assert.deepEqual(
    e92Result.rows.map(row => [row.stage, Number(row.users_count)]),
    [['view', 4], ['cart_after_view', 2], ['purchase_after_cart', 1]],
    'e92 must reject missing and out-of-order funnel events'
  );

  const e96Result = await runSelectExercise('e96');
  assert.deepEqual(
    e96Result.rows.map(row => [row.month, row.net_revenue, row.previous_month_revenue, row.mom_change_pct]),
    [
      ['2025-10-01', '136440.00', '139720.00', '-2.35'],
      ['2025-11-01', '123040.00', '136440.00', '-9.82'],
      ['2025-12-01', '125300.00', '123040.00', '1.84']
    ],
    'e96 must calculate Q4 net revenue with calendar-correct month comparisons'
  );

  await db.exec('BEGIN;');
  try {
    const removedNovemberFacts = await db.query(`
      UPDATE analytics_orders
      SET status = 'new'
      WHERE created_at >= TIMESTAMP '2025-11-01'
        AND created_at < TIMESTAMP '2025-12-01'
        AND status IN ('delivered', 'shipped', 'refunded')
      RETURNING order_id
    `);
    assert.ok(removedNovemberFacts.rows.length > 0, 'The e96 gap regression must remove all qualifying November revenue from the fixture');
    const gapRows = (await runSelectExercise('e96')).rows;
    const october = gapRows.find(row => row.month === '2025-10-01');
    const november = gapRows.find(row => row.month === '2025-11-01');
    const december = gapRows.find(row => row.month === '2025-12-01');
    assert.ok(october && november && december, 'e96 calendar must retain every reporting month when November has no qualifying orders');
    assert.equal(Number(november.net_revenue), 0, 'An empty qualifying month must be represented by zero net revenue');
    assert.equal(Number(november.previous_month_revenue), Number(october.net_revenue), 'November must compare with October');
    assert.equal(Number(november.mom_change_pct), -100, 'A month falling from positive revenue to zero must show -100%');
    assert.equal(Number(december.previous_month_revenue), 0, 'December must compare with zero-filled November, not skip back to October');
    assert.equal(december.mom_change_pct, null, 'MoM change from a zero previous-month denominator must remain NULL');
  } finally {
    await db.exec('ROLLBACK;');
  }

  const e97Result = await runSelectExercise('e97');
  const e97Oracle = await db.query(`
    WITH first_created AS (
      SELECT order_id, MIN(event_at) AS created_at
      FROM order_events
      WHERE event_type = 'created'
      GROUP BY order_id
    )
    SELECT 'created' AS stage, COUNT(*)::int AS orders_count
    FROM first_created
    UNION ALL
    SELECT 'shipped_after_created', COUNT(*)::int
    FROM first_created c
    WHERE EXISTS (
      SELECT 1 FROM order_events shipped
      WHERE shipped.order_id = c.order_id
        AND shipped.event_type = 'shipped'
        AND shipped.event_at > c.created_at
    )
    UNION ALL
    SELECT 'delivered_after_shipped', COUNT(*)::int
    FROM first_created c
    WHERE EXISTS (
      SELECT 1
      FROM order_events shipped
      JOIN order_events delivered
        ON delivered.order_id = shipped.order_id
       AND delivered.event_type = 'delivered'
       AND delivered.event_at > shipped.event_at
      WHERE shipped.order_id = c.order_id
        AND shipped.event_type = 'shipped'
        AND shipped.event_at > c.created_at
    )
  `);
  assert.deepEqual(e97Result.rows, e97Oracle.rows, 'e97 ordered funnel counts must match an independent EXISTS-based oracle');

  const e98Result = await runSelectExercise('e98');
  const e98Oracle = await db.query(`
    WITH metrics AS (
      SELECT s.store_id, s.store_name,
             (SELECT COUNT(*) FROM orders o WHERE o.store_id = s.store_id) AS all_orders,
             (SELECT COUNT(*) FROM orders o WHERE o.store_id = s.store_id AND o.status = 'delivered') AS delivered_orders
      FROM stores s
    )
    SELECT store_id, store_name, all_orders, delivered_orders,
           ROUND(100.0 * delivered_orders / NULLIF(all_orders, 0), 2) AS delivered_pct
    FROM metrics
    ORDER BY delivered_pct DESC NULLS LAST, store_id
  `);
  assert.deepEqual(e98Result.rows, e98Oracle.rows, 'e98 must preserve stores without orders and calculate delivery conversion correctly');

  const e99Result = await runSelectExercise('e99');
  const e99Oracle = await db.query(`
    WITH customer_city AS (
      SELECT s.city, c.customer_id, c.customer_name,
             COUNT(*) AS orders_count, SUM(o.total_amount) AS revenue
      FROM orders o
      JOIN customers c ON c.customer_id = o.customer_id
      JOIN stores s ON s.store_id = o.store_id
      WHERE o.status <> 'cancelled'
      GROUP BY s.city, c.customer_id, c.customer_name
    ),
    ranked AS (
      SELECT current_row.*,
             (SELECT SUM(other_row.revenue)
              FROM customer_city other_row
              WHERE other_row.city = current_row.city) AS city_revenue,
             1 + (SELECT COUNT(*)
                  FROM customer_city other_row
                  WHERE other_row.city = current_row.city
                    AND (
                      other_row.revenue > current_row.revenue
                      OR (
                        other_row.revenue = current_row.revenue
                        AND other_row.customer_id < current_row.customer_id
                      )
                    )) AS position
      FROM customer_city current_row
    )
    SELECT city, customer_name, orders_count, revenue,
           ROUND(100.0 * revenue / NULLIF(city_revenue, 0), 2) AS city_share_pct
    FROM ranked
    WHERE position <= 2
    ORDER BY city, position
  `);
  assert.deepEqual(e99Result.rows, e99Oracle.rows, 'e99 top-two customers and city shares must match independent correlated ranking');

  await db.exec("INSERT INTO orders VALUES (113, 1, NULL, 1, 'new', 0, '2026-01-16');");
  const fanOutWithEmptyOrder = await db.query(fanOutExercise.solution);
  assert.equal(fanOutWithEmptyOrder.rows.length, 13, 'Fan-out solution must retain an order with no item lines and no events');
  const emptyDetailOrder = fanOutWithEmptyOrder.rows.find(row => Number(row.order_id) === 113);
  assert.ok(emptyDetailOrder, 'Order without either detail source must remain in the result');
  assert.deepEqual([Number(emptyDetailOrder.items_amount), Number(emptyDetailOrder.events_count)], [0, 0], 'Missing item and event details must be represented as zero metrics');

  await db.exec('CREATE TEMP TABLE practice_categories (category_id INTEGER NOT NULL, category_name TEXT NOT NULL);');
  const invalidPrimaryKeyResult = await db.query(exercises.find(exercise => exercise.id === 'e61').checkQuery);
  assert.ok(invalidPrimaryKeyResult.rows.every(row => !row.is_primary_key), 'A table without PRIMARY KEY must fail the e61 structural check');
  await db.exec('DROP TABLE practice_categories;');
  const lessonExampleDb = new PGlite();
  try {
    await lessonExampleDb.exec(seedSQL);
    let runnableExamples = 0;
    for (const module of modules) {
      for (const lesson of module.lessons) {
        const example = lesson.example || '';
        if (!example.trim() || /pg_stat_statements|does_not_exist|\$\d+|^\s*psql\b|CREATE\s+(OR\s+REPLACE\s+)?(TEMP(ORARY)?\s+)?TABLE|CREATE\s+(OR\s+REPLACE\s+)?VIEW|CREATE\s+(OR\s+REPLACE\s+)?FUNCTION|CREATE\s+TRIGGER/i.test(example)) continue;
        const statements = sqlLexer.splitStatements(example);
        if (!statements.length || statements.some(statement => !['SELECT','WITH','EXPLAIN'].includes(sqlLexer.firstSqlKeyword(statement)))) continue;
        for (const statement of statements) {
          const keyword = sqlLexer.firstSqlKeyword(statement);
          if (keyword === 'EXPLAIN') continue;
          assert.equal(sqlLexer.readOnlyQueryKeyword(statement), 'SELECT', `Lesson example ${module.id}/${lesson.title} must be read-only`);
          const result = await lessonExampleDb.query(statement);
          assert.ok(result && Array.isArray(result.rows), `Lesson example ${module.id}/${lesson.title} must execute`);
        }
        runnableExamples++;
      }
    }
    const expectedExamples = modules.flatMap(module=>module.lessons.map(lesson=>({module,lesson}))).filter(item=>item.lesson.exampleResult);
    assert.ok(expectedExamples.length >= 14, 'Key lessons must show expected query results');
    assert.ok(appSource.includes('lesson?.tipTokens')&&!appSource.includes('${renderExampleBreakdown(l.example,l)}'), 'Lesson highlighting must use explicit topic tokens and avoid repetitive generic line explanations');
    for (const {module,lesson} of expectedExamples) {
      const statements = sqlLexer.splitStatements(lesson.example || '');
      assert.equal(statements.length,1, `Expected-result example ${module.id}/${lesson.title} must contain exactly one SQL statement`);
      const result = await lessonExampleDb.query(statements[0]);
      const expected = lesson.exampleResult;
      assert.deepEqual(result.rows.map(row=>expected.columns.map(column=>row[column])), expected.rows, `Expected result mismatch in ${module.id}/${lesson.title}`);
    }
    console.log(`Verified ${expectedExamples.length} lesson example result tables.`);
    assert.ok(runnableExamples >= 90, `Expected at least 90 executable lesson examples, got ${runnableExamples}`);
    console.log(`Executed ${runnableExamples} read-only lesson examples against the teaching schema.`);
  } finally {
    await lessonExampleDb.close();
  }
  for (const topic of sandboxTaskTopics) {
    for (const item of topic.tasks) {
      assert.equal(sqlLexer.readOnlyQueryKeyword(item.solution), 'SELECT', `Random task ${item.id} must be a read-only SELECT/CTE`);
      const result = await db.query(item.solution);
      assert.ok(result && Array.isArray(result.rows), `Random task ${item.id} did not execute`);
      randomChecked++;
    }
  }
  let projectTasksChecked = 0;
  for (const project of projects) {
    for (const task of project.tasks) {
      assert.equal(sqlLexer.readOnlyQueryKeyword(task.solution), 'SELECT', `Project task ${task.id} must be a read-only SELECT/CTE`);
      const result = await db.query(task.solution);
      assert.ok(result && Array.isArray(result.rows) && result.fields?.length > 0, `Project task ${task.id} must execute and return a tabular result`);
      assert.ok(result.rows.length > 0, `Project task ${task.id} must return data from the project dataset`);
      assert.ok(projectOracles[task.id], `Project task ${task.id} must have an independent result oracle`);
      const expected = await db.query(projectOracles[task.id]);
      assert.equal(resultMatches(normalize(result), normalize(expected), true), true, `Project task ${task.id} must match its independent analytical oracle`);
      projectTasksChecked++;
    }
  }
  assert.equal(projectTasksChecked, projectTaskCount, 'All nine analytical project tasks must execute against the seeded analytics datasets');
  console.log(`Executed ${projectTasksChecked} SQL solutions from the three analytical projects.`);
  console.log(`SQL Academy smoke test passed: ${modules.length} modules, ${modules.reduce((sum, module) => sum + module.lessons.length, 0)} lessons, ${quizQuestions.length} knowledge checks, ${glossary.length} glossary terms, ${reference.length} reference groups, ${checked} runnable exercises, ${randomChecked} random sandbox tasks, ${tables.rows.length} seed tables.`);
} finally {
  await db.close();
}

assert.ok((await readFile(new URL('../app.js', import.meta.url), 'utf8')).includes("PGlite.create({dataDir:'memory://'})"), 'Browser playground must initialize an explicit in-memory PGlite database');
assert.ok(!/(?<!\$)\$\('[^']+'\)\.forEach\s*\(/.test(appSource), 'All DOM collection iterations must use querySelectorAll helper');
assert.ok(appSource.includes("$$('[data-random-topic]').forEach("), 'Random topic checkboxes must be selected as a collection');

class BackupTestStorage {
  constructor() { this.values = new Map(); }
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}
const backupSource = new BackupTestStorage();
backupSource.setItem('sql-academy-progress-v1', JSON.stringify({
  lessons: ['foundations.relational-model'], exercises: ['e1'],
  quizAnswers: { 'foundations.relational-model:0': 1 }, exerciseQuizAnswers: { e1: 0 },
  assessmentResults: { foundations: { attempts: 2, bestScore: 4, passed: true } }
}));
backupSource.setItem('sql-academy-editor-v1', 'SELECT 1;');
backupSource.setItem('sql-academy-project-progress-v1', JSON.stringify(['ecommerce-monthly-net-revenue']));
backupSource.setItem('sql-academy-project-drafts-v1', JSON.stringify({ 'ecommerce-monthly-net-revenue': 'SELECT 2;' }));
backupSource.setItem('sql-academy-project-notes-v1', JSON.stringify({ ecommerce: 'Revenue grew.' }));
backupSource.setItem('sql-academy-project-reviews-v1', JSON.stringify({ ecommerce: 1 }));
backupSource.setItem('sql-academy-theme', 'light');
const learningBackup = createBackup(backupSource, '2026-11-08T20:00:00.000Z');
assert.equal(learningBackup.format, BACKUP_FORMAT);
assert.equal(learningBackup.version, BACKUP_VERSION);
assert.deepEqual(Object.keys(learningBackup.storage), [...BACKUP_STORAGE_KEYS]);
assert.deepEqual(parseBackup(JSON.stringify(learningBackup)), learningBackup);
const backupTarget = new BackupTestStorage();
backupTarget.setItem('sql-academy-editor-v1', 'SELECT 999;');
restoreBackup(backupTarget, learningBackup);
for (const key of BACKUP_STORAGE_KEYS) assert.equal(backupTarget.getItem(key), backupSource.getItem(key), 'Backup must restore ' + key);
const emptyBackup = parseBackup(createBackup(new BackupTestStorage()));
assert.ok(BACKUP_STORAGE_KEYS.every(key => emptyBackup.storage[key] === null), 'An empty browser profile must also be exportable');
assert.throws(() => parseBackup('{broken'), /корректный JSON/);
assert.throws(() => parseBackup({ ...learningBackup, format: 'other' }), /не резервная копия/i);
assert.throws(() => parseBackup({ ...learningBackup, version: 99 }), /не поддерживается/);
assert.throws(() => parseBackup({ ...learningBackup, storage: { ...learningBackup.storage, unknown: 'value' } }), /неизвестные разделы/);
assert.throws(() => parseBackup({ ...learningBackup, storage: { ...learningBackup.storage, 'sql-academy-theme': 'neon' } }), /тема оформления/);
assert.throws(() => parseBackup({ ...learningBackup, storage: { ...learningBackup.storage, 'sql-academy-project-progress-v1': '{bad' } }), /повреждённые данные/i);
assert.throws(() => parseBackup({ ...learningBackup, storage: { ...learningBackup.storage, 'sql-academy-project-notes-v1': JSON.stringify({ ecommerce: 42 }) } }), /объектом строк/);
class BackupFailingStorage extends BackupTestStorage {
  failOnce = true;
  setItem(key, value) {
    if (this.failOnce && key === 'sql-academy-project-drafts-v1') { this.failOnce = false; throw new Error('simulated quota failure'); }
    super.setItem(key, value);
  }
}
const failingTarget = new BackupFailingStorage();
failingTarget.failOnce = false;
for (const key of BACKUP_STORAGE_KEYS) {
  const value = backupSource.getItem(key);
  if (value !== null) failingTarget.setItem(key, 'old:' + value);
}
failingTarget.failOnce = true;
const beforeRollback = Object.fromEntries(BACKUP_STORAGE_KEYS.map(key => [key, failingTarget.getItem(key)]));
assert.throws(() => restoreBackup(failingTarget, learningBackup), /прежние данные сохранены/i);
assert.deepEqual(
  Object.fromEntries(BACKUP_STORAGE_KEYS.map(key => [key, failingTarget.getItem(key)])),
  beforeRollback,
  'A failed restore must roll back the original local data'
);
console.log('Progress backup checks passed: export, version and schema validation, restore, empty state and rollback.');
