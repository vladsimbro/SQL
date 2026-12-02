import {
  route, modules, courseLessons, libraryLessons, practiceTasks, variants, allTasks, schema, glossary,
  checkpoints, cumulativeCheckpoints, cases, byTask, levelLabel, sources
} from './catalog.js';
import { getLessonInsight } from './data/lesson-insights.js';
import { getWorkshopPrompt } from './data/lesson-workshops.js';
import { firstSqlKeyword, splitStatements } from './data/sql-utils.js';
import { readKeyword } from './grader.js';
import { exitCriteria } from './cases.js';
import {
  icon, esc, link, action, chip, topics, colorIcon, sectionHead, pageHead,
  pairs, checkmark, meter, codeBlock, list
} from './ui.js';

export const nav = [
  ['home', 'Обзор курса', 'home'],
  ['program', 'Программа', 'book'],
  ['practice', 'Задачник', 'terminal'],
  ['checks', 'Контрольные', 'clipboard'],
  ['projects', 'Проекты', 'bag'],
  ['sandbox', 'SQL-песочница', 'code'],
  ['reference', 'Справочник', 'database'],
  ['progress', 'Мой прогресс', 'chart']
];

const heroQuery = "SELECT status, COUNT(*) AS orders\nFROM orders\nGROUP BY status\nORDER BY orders DESC;";
const sample = "SELECT order_id, status, total_amount\nFROM orders\nORDER BY order_id\nLIMIT 5;";

const countDone = (items, set) => items.filter(item => set.has(item.id)).length;
const pct = (n, d) => Math.round(100 * n / (d || 1));
const readCount = state => countDone(courseLessons, state.read);
const gradedCount = state => countDone(allTasks, state.solved);
const checkCount = state => checkpoints.filter(check => check.tasks.every(item => state.solved.has(item.id))).length;
const nextLesson = state => courseLessons.find(lesson => !state.read.has(lesson.id)) || courseLessons.at(-1);
const lessonLink = lesson => '#lesson/' + lesson.id;
const taskLink = task => '#task/' + task.id;
const circle = (name, value, note, color) => `<div class="stat"><div class="stat-top">${colorIcon(name, color)}<strong>${value}</strong></div><p>${note}</p></div>`;

export function shell(routeId, state) {
  const selected = id => id === routeId ? ' aria-current="page"' : '';
  const menu = items => items.map(([id, title, glyph]) =>
    `<a href="#${id}" class="nav-link"${selected(id)}>${icon(glyph, 19)}<span>${title}</span></a>`).join('');
  const count = readCount(state);
  return `
    <a class="brand" href="#home"><img src="./mark.svg" alt="" width="40" height="40"><div><strong>SQL Практикум</strong><small>Школа аналитики данных</small></div></a>
    <nav aria-label="Основная навигация">
      <div class="nav-label">ОБУЧЕНИЕ</div>${menu(nav.slice(0, 5))}
      <div class="nav-label">ИНСТРУМЕНТЫ</div>${menu(nav.slice(5))}
    </nav>
    <div class="side-tail">
      <a class="side-progress" href="#progress"><span>Уроки маршрута <b>${count} / ${courseLessons.length}</b></span>${meter(pct(count, courseLessons.length), 'Прочитано уроков')}</a>
      <span class="side-foot">PostgreSQL <i></i> Metabase</span>
    </div>`;
}

export function header(routeId) {
  const [, title, glyph] = nav.find(([id]) => id === routeId) || nav[0];
  return `<button type="button" class="icon-button mobile-menu" data-action="menu" aria-label="Открыть меню" aria-expanded="false" aria-controls="sidebar">${icon('menu')}</button>
    <div class="crumb">${icon(glyph, 17)} <span>${title}</span></div>
    <button type="button" class="search-trigger" data-action="search" aria-label="Поиск по курсу">${icon('search', 18)} <span>Поиск по курсу</span> <kbd>Ctrl K</kbd></button>`;
}

function moduleCard(unit, index, state) {
  const done = countDone(unit.lessons, state.read);
  return `<a href="#unit/${unit.id}" class="unit-card">
    <div class="unit-top">${colorIcon(unit.icon, unit.color)}<span>Модуль ${String(index + 1).padStart(2, '0')}</span></div>
    <h3>${esc(unit.title)}</h3><p>${esc(unit.intro)}</p>
    <div class="unit-bottom">${topics(unit.topics.slice(0, 3))}<span>${done ? done + ' / ' : ''}${unit.lessons.length} ${unit.lessons.length < 5 ? 'урока' : 'уроков'}</span></div>
  </a>`;
}

export function home(state) {
  const next = nextLesson(state);
  const started = readCount(state) > 0;
  return `
    <section class="hero">
      <div class="hero-text">
        <div class="hero-product"><span></span> PostgreSQL + Metabase</div>
        <h1>SQL и Metabase<br> с нуля</h1>
        <p>Пиши запросы на учебных данных, решай задачи аналитика и собери дашборд для портфолио.</p>
        <div class="button-row">${link(lessonLink(next), started ? 'Продолжить обучение' : 'Начать обучение', 'button hero-primary', 'play')}${link('#program', 'Программа курса', 'button hero-secondary')}</div>
      </div>
      <div class="hero-demo">
        <div class="demo-header"><span class="window-dots"><i></i><i></i><i></i></span><span>orders_by_status.sql</span><span class="demo-live">PostgreSQL</span></div>
        ${codeBlock(heroQuery, 'hero-code')}
        <div class="demo-results">
          <div class="demo-result-head">${icon('chart', 15)} Результат <span>4 строки</span></div>
          <div class="demo-table">
            <div class="demo-tr"><span>delivered</span><div><i style="width:100%"></i></div><b>6</b></div>
            <div class="demo-tr"><span>shipped</span><div><i style="width:50%"></i></div><b>3</b></div>
            <div class="demo-tr"><span>new</span><div><i style="width:33%"></i></div><b>2</b></div>
            <div class="demo-tr"><span>cancelled</span><div><i style="width:17%"></i></div><b>1</b></div>
          </div>
        </div>
      </div>
    </section>
    <div class="stats">
      ${circle('book', route.length, 'модулей курса', 'violet')}
      ${circle('terminal', practiceTasks.length + variants.length, 'задач и вариантов', 'cyan')}
      ${circle('clipboard', checkpoints.length, 'основных контрольных', 'mint')}
      ${circle('bag', cases.length, 'проекта для портфолио', 'amber')}
    </div>
    <section class="page-section">
      ${sectionHead('Маршрут обучения', 'От первой выборки до собственной аналитической работы.', link('#program', 'Вся программа', 'button secondary compact'))}
      <div class="unit-grid">${route.map((unit, i) => moduleCard(unit, i, state)).join('')}</div>
    </section>
    <section class="page-section feature-band">
      <div><h2>Проверяй знания в работе</h2><p>На контрольных ты сам выбираешь способ решения. В проектах пригодятся сразу SQL, проверка метрик и выводы для команды.</p></div>
      ${link('#projects', 'Посмотреть проекты', 'button primary', 'bag')}
    </section>`;
}

export function program(state) {
  return pageHead('Учебный маршрут', 'Программа курса', 'Осваивай теорию по порядку, практикуй её на учебной базе и возвращайся к пройденным темам в контрольных.',
    link(lessonLink(nextLesson(state)), readCount(state) ? 'Продолжить обучение' : 'Первый урок', 'button primary', 'play')) +
    `<div class="unit-grid">${route.map((unit, index) => moduleCard(unit, index, state)).join('')}</div>
      <section class="page-section panel"><h2>Что сможешь сделать после курса</h2>${list(exitCriteria, 'ul')}
      <p class="muted">Маршрут покрывает SQL и BI-часть работы начинающего аналитика. Для конкретной позиции отдельно проверь требования к статистике, Excel и Python.</p></section>`;
}

function unitNav(unit, active, state) {
  return `<aside class="panel lesson-nav"><h2>${esc(unit.title)}</h2><div class="lesson-nav-links">
     ${unit.lessons.map((lesson, index) => `<a href="${lessonLink(lesson)}"${lesson.id === active ? ' aria-current="page"' : ''}>
       ${checkmark(state.read.has(lesson.id))}<span><small>Урок ${index + 1}</small>${esc(lesson.title)}</span></a>`).join('')}
     </div>${link('#unit/' + unit.id, 'О модуле', 'text-link')}</aside>`;
}

export function unitPage(unit, state) {
  const check = checkpoints.find(item => item.after === unit.id);
  return pageHead('Модуль ' + (route.indexOf(unit) + 1) + ' из ' + route.length, unit.title, unit.intro,
    link(lessonLink(unit.lessons.find(item => !state.read.has(item.id)) || unit.lessons[0]), 'Открыть урок', 'button primary')) +
    `<div class="detail-grid"><article class="panel flow"><h2>Чему научишься</h2><p>${esc(unit.evidence)}</p>${topics(unit.topics)}
      <h2>Закрепление</h2>
      ${check ? `<p>После уроков реши контрольную «${esc(check.title)}». В ней снова встретятся темы из предыдущих модулей.</p>
      ${link('#check/' + check.id, 'Открыть контрольную', 'button secondary', 'clipboard')}` :
      unit.id === 'metabase' ? `<p>Собери модель, карточки и дашборд. Приложи результаты сверок и аналитическую записку.</p>${link('#project/metabase-sales', 'Итоговый проект', 'button secondary', 'bag')}` :
      `<p>Проверь, что можешь объяснить зерно таблицы, ключ и состав SELECT. Практика доступна после примера в каждом уроке.</p>`}
      ${unit.legacy.length ? link('#reference', 'Дополнительные уроки и схема', 'text-link') : ''}
    </article>${unitNav(unit, '', state)}</div>`;
}

export function editor(key, value, { task, title = 'SQL-редактор' } = {}) {
  const mode = task && ['mutation', 'transaction'].includes(task.mode) ? 'Временная база для изменений' : 'PostgreSQL · учебные данные';
  const lines = Math.min(20, Math.max(6, value.split('\n').length));
  const help = task?.category === 'check' ? 'Проверка по результату' : 'Ctrl + Enter';
  return `<div class="editor" data-editor="${esc(key)}"${task ? ' data-task="' + esc(task.id) + '"' : ''}>
    <div class="editor-head">${icon('terminal', 17)} <strong>${esc(title)}</strong><small>${mode}</small></div>
    <div class="editor-field"><label class="sr-only" for="sql-${esc(key)}">SQL-запрос</label>
      <textarea id="sql-${esc(key)}" data-draft="${esc(key)}" rows="${lines}" spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off" placeholder="Напиши запрос здесь">${esc(value)}</textarea>
    </div>
    <div class="editor-actions">${action('run', task ? 'Проверить решение' : 'Выполнить SQL', 'button primary compact', 'play')}<span>${help}</span></div>
    <div class="query-output" aria-live="polite"></div></div>`;
}

function downloads() {
  return `<div class="button-row">
    <a class="button secondary" href="./lab/compose.yaml" download>${icon('download', 17)} compose.yaml</a>
    <a class="button secondary" href="./lab/warehouse.sql" download>${icon('download', 17)} warehouse.sql</a></div>`;
}

export function lessonPage(lesson, state) {
  const read = state.read.has(lesson.id);
  const following = courseLessons[courseLessons.indexOf(lesson) + 1];
  const unitTasks = practiceTasks.filter(task => task.lesson === lesson.id);
  const legacy = (lesson.library || []).map(id => libraryLessons.find(item => item.unit.id === id)).filter(Boolean);
  return pageHead('Модуль ' + (lesson.unitIndex + 1) + ' · ' + lesson.unit.title, lesson.title, lesson.lead) +
    `<div class="detail-grid"><article class="flow">
      <div class="panel lesson-copy">${lesson.sections.map(([title, text]) => `<section><h2>${esc(title)}</h2><p>${esc(text)}</p></section>`).join('')}</div>
      ${lesson.example ? `<section class="lesson-block"><h2>Разбор на данных</h2>
        ${editor('lesson-' + lesson.id, state.drafts['lesson-' + lesson.id] ?? lesson.example, { title: 'Пример урока' })}
        ${list(lesson.walkthrough)}
       </section>` : ''}
      ${lesson.snippet ? `<section class="lesson-block"><h2>${lesson.setup ? 'Команды запуска' : 'Шаблон для Metabase'}</h2>${codeBlock(lesson.snippet)}${lesson.setup ? downloads() : ''}</section>` : ''}
      <aside class="callout">${icon('bulb', 20)}<div><strong>На что обратить внимание</strong><p>${esc(lesson.pitfall)}</p></div></aside>
      ${unitTasks.length ? `<section class="lesson-block"><h2>Попробуй самостоятельно</h2><div class="stack">${unitTasks.map(item => taskRow(item, state)).join('')}</div></section>` : ''}
      ${lesson.handsOn ? `<section class="panel"><h2>Практика в Metabase</h2><p class="muted">Отмечай после проверки в своём стенде.</p>
        <div class="check-list">${lesson.handsOn.map((text, index) => checkedItem('bi-' + lesson.id + '-' + index, text, state)).join('')}</div>
      </section>` : ''}
      ${legacy.length || lesson.sources?.length ? `<details class="panel"><summary>Углубиться в тему</summary>
        ${legacy.length ? `<ul class="resource-links">${legacy.map(item => `<li><a href="#reading/${item.id}">${esc(item.unit.title)}</a></li>`).join('')}</ul>` : ''}
        ${lesson.sources?.length ? pairs(lesson.sources) : ''}</details>` : ''}
    <div class="lesson-footer">${action('read', read ? 'Урок прочитан' : 'Отметить как прочитанный', read ? 'button soft-success' : 'button secondary', 'check', 'data-id="' + lesson.id + '" aria-pressed="' + read + '"')}
      ${following ? link(lessonLink(following), 'Следующий урок', 'button primary') : link('#project/metabase-sales', 'Итоговый проект', 'button primary')}</div>
    </article>${unitNav(lesson.unit, lesson.id, state)}</div>`;
}

function taskRow(task, state) {
  return `<a href="${taskLink(task)}" class="task-row"><span class="task-main"><strong>${esc(task.title)}</strong><small>${esc(task.unit || levelLabel[task.category] || 'Задание')}</small></span>${checkmark(state.solved.has(task.id))}</a>`;
}

export function practice(state) {
  return pageHead('Самостоятельная практика', 'Задачник SQL', 'Выбери тему или открой случайный вариант. Редактор выполнит запрос в PostgreSQL и сравнит результат с условием.',
    action('random', 'Случайная задача', 'button primary', 'play')) +
    `<div class="panel filter-panel">
      <label class="search-field">${icon('search', 19)}<span class="sr-only">Поиск задач</span><input id="task-search" placeholder="Поиск по названию, теме или условию" value="${esc(state.taskSearch)}"></label>
      <label><span class="sr-only">Тип задач</span><select id="task-group">
      ${[['all', 'Все задачи'], ['lesson', 'По урокам'], ['bank', 'Тематический банк'], ['variant', 'Варианты для повторения'], ['solved', 'Решённые']].map(([value, name]) =>
        `<option value="${value}"${state.taskGroup === value ? ' selected' : ''}>${name}</option>`).join('')}
      </select></label></div><div id="task-results">${practiceResults(state)}</div>`;
}

export function practiceResults(state) {
  const query = state.taskSearch.trim().toLocaleLowerCase('ru');
  const filtered = [...practiceTasks, ...variants].filter(item => {
    const group = state.taskGroup;
    return (group === 'all' || group === item.category || group === 'solved' && state.solved.has(item.id))
      && (!query || [item.title, item.unit, item.prompt].join(' ').toLocaleLowerCase('ru').includes(query));
  });
  const pageSize = 18;
  const start = state.taskPage * pageSize;
  const pages = Math.ceil(filtered.length / pageSize);
  if (!filtered.length) return '<div class="empty panel">По этому запросу задач нет. Попробуй другое слово или тип задач.</div>';
  return `<div class="results-count">Найдено ${filtered.length} · показаны ${start + 1}–${Math.min(start + pageSize, filtered.length)}</div><div class="stack">
    ${filtered.slice(start, start + pageSize).map(item => taskRow(item, state)).join('')}</div>
    ${pages > 1 ? `<div class="pagination">${state.taskPage > 0 ? action('page', 'Назад', 'button secondary', '', 'data-page="' + (state.taskPage - 1) + '"') : ''}<span>${state.taskPage + 1} / ${pages}</span>
    ${state.taskPage + 1 < pages ? action('page', 'Дальше', 'button secondary', '', 'data-page="' + (state.taskPage + 1) + '"') : ''}</div>` : ''}`;
}

function schemaDetails(items = schema) {
  return `<div class="schema-list">${items.map(table => `<details class="schema-item"><summary><code>${esc(table.name)}</code><span>${esc(table.grain)}</span></summary>
    <div class="table-wrap"><table><thead><tr><th>Поле</th><th>Тип</th><th>Смысл</th></tr></thead><tbody>
    ${table.columns.map(([name, type, desc]) => `<tr><td><code>${esc(name)}</code></td><td>${esc(type)}</td><td>${esc(desc)}</td></tr>`).join('')}
    </tbody></table></div></details>`).join('')}</div>`;
}

export function taskPage(task, state) {
  const isCheck = task.category === 'check';
  const back = isCheck ? '#check/' + task.parent : task.category === 'project' ? '#project/' + task.parent :
    task.lesson ? '#lesson/' + task.lesson : '#practice';
  const siblings = allTasks.filter(item => item.parent && item.parent === task.parent && item.category === task.category);
  const following = siblings[siblings.indexOf(task) + 1];
  const done = state.solved.has(task.id);
  const prompt = task.prompt || task.task;
  return pageHead(levelLabel[task.category], task.title, prompt, link(back, 'К списку', 'button secondary')) +
    `<div class="detail-grid task-workspace"><article class="flow">
      ${done ? '<div class="passed-note">Задание зачтено</div>' : ''}
      <div class="task-rule">${task.strictNames ? 'Проверяются значения и имена столбцов из задания.' : 'Порядок столбцов следует условию. Имена можно выбрать свои.'} ${task.orderMatters ? 'Порядок строк проверяется.' : 'Порядок строк свободный.'} ${task.variant ? 'Для зачёта запрос должен работать на двух наборах данных.' : ''}</div>
      ${editor('task-' + task.id, state.drafts['task-' + task.id] ?? '', { task })}
      ${!isCheck && task.hint ? `<details class="panel"><summary>Подсказка</summary><p>${esc(task.hint)}</p>${task.hint2 ? `<details><summary>Ещё подсказка</summary><p>${esc(task.hint2)}</p></details>` : ''}</details>` : ''}
      ${!isCheck || done ? `<details class="panel" id="solution"><summary>Разбор решения</summary><p>Это один из способов получить нужный результат.</p>${codeBlock(task.solution)}</details>` : '<p class="muted" id="solution-locked">Разбор откроется после зачёта.</p>'}
      <div class="lesson-footer">${link(back, 'К списку задач', 'button secondary')}${following ? link(taskLink(following), 'Следующая задача', 'button primary') : ''}</div>
    </article><aside class="panel schema-side"><h2>Схема базы</h2>${schemaDetails()}</aside></div>`;
}

export function sandbox(state) {
  return pageHead('Тренажёр PostgreSQL', 'SQL-песочница', 'Проверяй идеи на учебной базе. Режим чтения подходит для SELECT, CTE, оконных функций и EXPLAIN.') +
    `<div class="detail-grid task-workspace"><article class="flow">
      ${editor('sandbox', state.drafts.sandbox ?? sample)}
      <div class="button-row">${action('sample', 'Загрузить пример', 'button secondary', 'code')}${link('#practice', 'Выбрать задание', 'button secondary')}</div>
      <div class="callout">${icon('database', 20)}<div><strong>Три набора данных</strong><p>orders — компактный магазин для первых тем. analytics_orders и таблицы analytics_* — история 2023–2025 годов. product_events описывает действия в сессиях.</p></div></div>
    </article><aside class="panel schema-side"><h2>Таблицы и поля</h2>${schemaDetails(schema)}</aside></div>`;
}

export function checksPage(state) {
  return pageHead('Накопительная аттестация', 'Контрольные работы', 'В каждой работе понадобятся темы из нескольких модулей. Решения откроются после зачёта. Время указано для самостоятельной тренировки.') +
    `<div class="unit-grid checks-grid">
      ${checkpoints.map((check, index) => `<a href="#check/${check.id}" class="unit-card">
        <div class="unit-top">${colorIcon('clipboard', ['violet', 'mint', 'cyan'][index % 3])}<span>${check.time} мин</span></div>
        <h3>${esc(check.title)}</h3><p>${esc(check.description)}</p>${topics(check.skills)}
        <div class="unit-bottom"><span>Решено ${countDone(check.tasks, state.solved)} / ${check.tasks.length}</span></div>
      </a>`).join('')}
    </div><details class="page-section panel"><summary>Дополнительные контрольные по основам</summary><div class="stack">${cumulativeCheckpoints.map(check => `<a class="task-row" href="#check/${check.id}"><strong>${esc(check.title)}</strong><span>${countDone(check.tasks, state.solved)} / ${check.tasks.length}</span></a>`).join('')}</div></details>`;
}

export function checkPage(check, state) {
  const unit = route.find(unit => unit.id === check.after);
  const completed = countDone(check.tasks, state.solved);
  return pageHead('Накопительная контрольная', check.title, check.description, link('#checks', 'К контрольным', 'button secondary')) +
    `<div class="detail-grid"><div class="flow"><div class="panel"><h2>Условия прохождения</h2><p>Пиши запросы самостоятельно. Запрос проверяется на учебном и изменённом наборе данных. Для зачёта реши все задачи.</p>
      ${topics(check.skills)}${check.time ? `<p class="muted">Ориентир по времени — ${check.time} мин.</p>` : ''}</div>
      <section><h2>Задания</h2><div class="stack">${check.tasks.map(item => taskRow(byTask.get(item.id), state)).join('')}</div></section>
    </div><aside class="panel lesson-nav"><h2>Результат</h2><strong class="metric-number">${completed} / ${check.tasks.length}</strong><p>${completed === check.tasks.length ? 'Контрольная зачтена' : 'Заданий зачтено'}</p>
    ${meter(pct(completed, check.tasks.length), 'Решено в контрольной')}${unit ? link('#unit/' + unit.id, 'Модуль для повторения', 'text-link') : ''}</aside></div>`;
}

export function projectsPage(state) {
  return pageHead('Практика для портфолио', 'Аналитические проекты', 'У каждого проекта есть заказчик, данные, условия расчёта, SQL-задачи и требования к результату. Сохрани записку и проверь выводы.') +
    `<div class="project-grid">${cases.map(project => `<a href="#project/${project.id}" class="unit-card project-card">
      <div class="unit-top">${colorIcon(project.icon, project.color)}<span>${esc(project.level)}</span></div>
      <h3>${esc(project.title)}</h3><p>${esc(project.subtitle)}</p>
      <p class="project-description">${esc(project.objective)}</p>
      <div class="unit-bottom"><span>Решено ${countDone(project.tasks, state.solved)} / ${project.tasks.length}</span>${chip(project.id === 'metabase-sales' ? 'SQL + Metabase' : 'SQL')}</div>
    </a>`).join('')}</div>`;
}

function checkedItem(id, text, state) {
  return `<label class="check-item"><input type="checkbox" data-check-item="${esc(id)}"${state.checklist.has(id) ? ' checked' : ''}><span>${esc(text)}</span></label>`;
}

export function projectPage(project, state) {
  const done = countDone(project.tasks, state.solved);
  const notesKey = 'project-note-' + project.id;
  return pageHead(project.subtitle, project.title, project.context, link('#projects', 'К проектам', 'button secondary')) +
    `<div class="detail-grid"><article class="flow">
      <section class="panel"><h2>Что нужно сделать</h2><p>${esc(project.objective)}</p><p><strong>Данные:</strong> ${esc(project.dataset)}</p>${list(project.deliverables)}
        ${project.id === 'metabase-sales' ? downloads() : ''}</section>
      <section><h2>Выборки и расчёты</h2><div class="stack">${project.tasks.map(task => taskRow(byTask.get(task.id), state)).join('')}</div></section>
      <section class="panel"><h2>${esc(project.wrapUp.title)}</h2><p>${esc(project.wrapUp.notePrompt)}</p>
        ${project.wrapUp.checks ? list(project.wrapUp.checks, 'ul') : ''}
        <p class="muted">${esc(project.wrapUp.limitation)}</p>
        <label class="notes-label" for="project-note">Твоя аналитическая записка</label>
        <textarea id="project-note" class="notes-input" rows="7" data-draft="${notesKey}" placeholder="Наблюдения, вывод и следующая проверка">${esc(state.drafts[notesKey] ?? '')}</textarea>
        <div class="button-row">${action('project-export', 'Скачать материалы проекта', 'button secondary', 'download', 'data-id="' + project.id + '"')}</div>
      </section>
    </article><aside class="panel lesson-nav"><h2>Критерии сдачи</h2><p class="muted">SQL-задачи: ${done} / ${project.tasks.length}</p>
      ${meter(pct(done, project.tasks.length), 'Задачи проекта')}
      <div class="check-list">${project.deliverables.map((text, i) => checkedItem('case-' + project.id + '-' + i, text, state)).join('')}</div>
      ${project.id === 'metabase-sales' ? link('#unit/metabase', 'Уроки Metabase', 'text-link') : ''}</aside></div>`;
}

export function reference(state) {
  return pageHead('Дополнительные материалы', 'Справочник', 'Открой схему учебной базы, найди определение или углубись в PostgreSQL.') +
    `<div class="panel filter-panel"><label class="search-field">${icon('search', 19)}<span class="sr-only">Поиск по справочнику</span>
    <input id="reference-search" value="${esc(state.referenceSearch)}" placeholder="Найти урок, таблицу или термин"></label></div>
    <div id="reference-results">${referenceResults(state.referenceSearch)}</div>`;
}

export function referenceResults(value) {
  const query = value.trim().toLocaleLowerCase('ru');
  const matches = text => text.toLocaleLowerCase('ru').includes(query);
  const units = modules.map(unit => ({ unit, lessons: libraryLessons.filter(lesson => lesson.unit.id === unit.id && matches(lesson.title + ' ' + unit.title)) })).filter(entry => entry.lessons.length);
  const terms = glossary.filter(([term, desc]) => matches(term + ' ' + desc));
  const tables = schema.filter(table => matches([table.name, table.grain, ...table.columns.flat()].join(' ')));
  return `${tables.length ? `<section class="page-section panel"><h2>Схема базы</h2>
    ${schemaDetails(tables)}</section>` : ''}
    ${units.length ? `<section class="page-section panel"><h2>Библиотека PostgreSQL</h2><p class="muted">${libraryLessons.length} дополнительных урока.</p>
    <div class="stack">${units.map(({ unit, lessons }) => `<details class="schema-item"${query ? ' open' : ''}><summary>${esc(unit.title)} <span>${lessons.length} уроков</span></summary>
        <ul class="resource-links">${lessons.map(lesson => `<li><a href="#reading/${lesson.id}">${esc(lesson.title)}</a></li>`).join('')}</ul></details>`).join('')}</div></section>` : ''}
    ${terms.length ? `<section class="page-section panel"><h2>Термины</h2><dl class="terms">${terms.map(([name, desc]) => `<dt>${esc(name)}</dt><dd>${esc(desc)}</dd>`).join('')}</dl></section>` : ''}
    ${!query ? `<section class="page-section panel"><h2>Источники и ориентиры</h2>${pairs(sources)}</section>` : ''}
    ${query && !terms.length && !units.length && !tables.length ? '<div class="panel empty">Совпадений нет.</div>' : ''}`;
}

export function libraryPage(lesson, state) {
  const canRun = lesson.example && splitStatements(lesson.example).filter(part => firstSqlKeyword(part)).length === 1 && readKeyword(lesson.example);
  const insight = getLessonInsight(lesson.unit.id, lesson.index);
  const workshop = getWorkshopPrompt(lesson.unit.id, lesson.index);
  const related = (lesson.practiceIds || []).map(id => byTask.get(id)).filter(Boolean);
  const quiz = (lesson.quiz || [])[0];
  return pageHead(lesson.unit.title, lesson.title, state.libraryRead.has(lesson.id) ? 'Этот материал уже отмечен в предыдущей версии курса.' : 'Дополнительный материал по PostgreSQL.', link('#reference', 'К справочнику', 'button secondary')) +
    `<article class="flow narrow"><section class="panel lesson-copy">
      ${lesson.body.split(/\n\s*\n/).map(text => `<p>${esc(text)}</p>`).join('')}
      ${insight ? `<h2>Почему так работает</h2><p>${esc(insight)}</p>` : ''}</section>
      ${lesson.example ? `<section><h2>Пример</h2>${canRun ? editor('reading-' + lesson.id, state.drafts['reading-' + lesson.id] ?? lesson.example) : codeBlock(lesson.example)}</section>` : ''}
      ${lesson.note || workshop ? `<section class="callout">${icon('bulb')}<div><strong>Проверь понимание</strong>${lesson.note ? `<p>${esc(lesson.note)}</p>` : ''}${workshop ? `<p>${esc(workshop)}</p>` : ''}</div></section>` : ''}
      ${quiz ? `<section class="panel"><h2>Вопрос для самопроверки</h2><p>${esc(quiz.question)}</p>${list(quiz.options)}<details><summary>Показать ответ</summary><p><strong>${esc(quiz.options[quiz.answer])}</strong></p><p>${esc(quiz.explanation)}</p></details></section>` : ''}
      ${related.length ? `<section><h2>Упражнения по теме</h2><div class="stack">${related.map(task => taskRow(task, state)).join('')}</div></section>` : ''}
    </article>`;
}

export function progress(state) {
  const read = readCount(state);
  return pageHead('Личное обучение', 'Мой прогресс', 'Отметки об уроках, SQL-зачёты и чек-листы хранятся в этом браузере. Для переноса скачай резервную копию.',
    link(lessonLink(nextLesson(state)), 'Продолжить курс', 'button primary')) +
    `<div class="stats">${circle('book', read + '/' + courseLessons.length, 'уроков прочитано', 'violet')}
      ${circle('terminal', gradedCount(state), 'SQL-задач зачтено', 'cyan')}
      ${circle('clipboard', checkCount(state) + '/' + checkpoints.length, 'контрольных зачтено', 'mint')}
      ${circle('dashboard', [...state.checklist].filter(id => id.startsWith('bi-')).length, 'шагов в Metabase отмечено', 'pink')}</div>
    <section class="page-section panel"><h2>Прогресс по модулям</h2><div class="progress-list">${route.map(unit => {
      const completed = countDone(unit.lessons, state.read);
      return `<div><a href="#unit/${unit.id}">${esc(unit.title)}</a><span>${completed} / ${unit.lessons.length}</span>${meter(pct(completed, unit.lessons.length), unit.title)}</div>`;
    }).join('')}</div></section>
    <section class="page-section panel"><h2>Самопроверка перед собеседованием</h2>
      <div class="check-list">${exitCriteria.map((text, index) => checkedItem('exit-' + index, text, state)).join('')}</div></section>
    <section class="page-section panel"><h2>Резервная копия</h2><div class="button-row">
      ${action('backup', 'Скачать прогресс', 'button secondary', 'download')}${action('import', 'Загрузить прогресс', 'button secondary', 'upload')}
      <input id="import-file" type="file" accept=".json,application/json" hidden></div></section>`;
}

export function searchResults(value) {
  const query = value.trim().toLocaleLowerCase('ru');
  if (query.length < 2) return '<p class="muted">Введите хотя бы два символа.</p>';
  const items = [
    ...courseLessons.map(lesson => [lesson.title, 'Урок · ' + lesson.unit.title, lessonLink(lesson), lesson.lead]),
    ...cases.map(project => [project.title, 'Проект', '#project/' + project.id, project.subtitle]),
    ...checkpoints.map(check => [check.title, 'Контрольная', '#check/' + check.id, check.skills.join(' ')]),
    ...libraryLessons.map(lesson => [lesson.title, 'Справочник', '#reading/' + lesson.id, lesson.unit.title]),
    ...practiceTasks.map(task => [task.title, 'SQL-задача', taskLink(task), task.unit])
  ].filter(item => [item[0],item[1],item[3]].join(' ').toLocaleLowerCase('ru').includes(query)).slice(0, 16);
  return items.length ? items.map(([title, label, href]) => `<a class="task-row" href="${href}"><span class="task-main"><strong>${esc(title)}</strong><small>${esc(label)}</small></span></a>`).join('') :
    '<p class="muted">Совпадений нет.</p>';
}

export function searchDialog() {
  return `<dialog id="search-dialog"><div class="dialog-head"><h2>Поиск по курсу</h2><button class="icon-button" type="button" data-action="close-search" aria-label="Закрыть">${icon('close')}</button></div>
    <label class="search-field">${icon('search', 18)}<span class="sr-only">Поисковый запрос</span><input id="global-search" autofocus placeholder="Например, CTE или воронка"></label>
    <div id="global-results" class="stack search-results">${searchResults('')}</div></dialog>`;
}

export function resultTable(result, elapsed) {
  const text = value => value === null ? '<span class="null-cell">NULL</span>' :
    esc(value instanceof Date ? value.toISOString() : typeof value === 'object' ? JSON.stringify(value, (_, v) => typeof v === 'bigint' ? String(v) : v) : value);
  return `<div class="result-head"><strong>Результат запроса</strong><span>${result.count} строк · ${elapsed} мс${result.count > result.rows.length ? ' · первые ' + result.rows.length : ''}</span></div>
    ${result.columns.length ? `<div class="table-wrap"><table><thead><tr>${result.columns.map(name => `<th scope="col">${esc(name)}</th>`).join('')}</tr></thead>
    <tbody>${result.rows.map(row => `<tr>${row.map(value => '<td>' + text(value) + '</td>').join('')}</tr>`).join('')}</tbody></table></div>` : ''}
    ${!result.count ? '<p class="result-empty">Запрос выполнился. Строк результата нет.</p>' : ''}`;
}
