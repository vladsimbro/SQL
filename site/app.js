import {
  route, courseLessons, libraryLessons, practiceTasks, variants, byTask, cases, checkpoints, cumulativeCheckpoints
} from './catalog.js';
import { migrateProgress } from './data/progress-utils.js';
import { BACKUP_FORMAT as OLD_FORMAT, parseBackup } from './data/backup-utils.js';
import {
  shell, header, home, program, unitPage, lessonPage, practice, practiceResults, taskPage, sandbox,
  checksPage, checkPage, projectsPage, projectPage, reference, referenceResults, libraryPage, progress,
  searchDialog, searchResults, resultTable
} from './views.js';
import { esc, codeBlock, icon } from './ui.js';

const key = 'sql-praktikum-2026-v1';
const backupFormat = 'sql-praktikum-progress';
const content = document.querySelector('#content');
const sidebar = document.querySelector('#sidebar');
const toast = document.querySelector('#toast');
let toastTimer;
let storageWarning = false;

function fromJSON(raw, fallback) {
  try {
    return JSON.parse(raw) ?? fallback;
  } catch {
    return fallback;
  }
}

function getRaw(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function normalize(payload) {
  const values = name => Array.isArray(payload?.[name]) ? [...new Set(payload[name].filter(item => typeof item === 'string').slice(0, 10000))] : [];
  const drafts = payload?.drafts && typeof payload.drafts === 'object' && !Array.isArray(payload.drafts)
    ? Object.fromEntries(Object.entries(payload.drafts).filter(([id, value]) => /^[\w.-]+$/.test(id) && typeof value === 'string' && value.length <= 150000))
    : {};
  return { read: values('read'), solved: values('solved'), checklist: values('checklist'), libraryRead: values('libraryRead'), drafts };
}

function legacyState(readRaw = getRaw) {
  const json = (name, fallback) => fromJSON(readRaw(name), fallback);
  const old = json('sql-academy-progress-v1', {});
  const modules = [...new Map(libraryLessons.map(item => [item.unit.id, item.unit])).values()];
  const legacy = migrateProgress(old, modules).progress;
  const drafts = Object.create(null);
  const oldDrafts = [
    [legacy.lessonLabDrafts, 'reading-'], [legacy.lessonPracticeDrafts, 'task-'],
    [legacy.checkpointDrafts, 'task-'], [json('sql-academy-project-drafts-v1', {}), 'task-'],
    [json('sql-academy-project-notes-v1', {}), 'project-note-']
  ];
  for (const [entries, prefix] of oldDrafts) {
    for (const [id, text] of Object.entries(entries || {})) {
      if (typeof text === 'string') drafts[prefix + id] = text;
    }
  }
  const sandbox = readRaw('sql-academy-editor-v1');
  if (sandbox) drafts.sandbox = sandbox;
  const projectProgress = json('sql-academy-project-progress-v1', []);
  return normalize({
    libraryRead: legacy.lessons,
    solved: [...legacy.exercises, ...legacy.checkpointTasks, ...(Array.isArray(projectProgress) ? projectProgress : [])],
    drafts
  });
}

function rehydrate(snapshot) {
  return {
    ...snapshot,
    read: new Set(snapshot.read), solved: new Set(snapshot.solved), checklist: new Set(snapshot.checklist),
    libraryRead: new Set(snapshot.libraryRead), drafts: Object.assign(Object.create(null), snapshot.drafts)
  };
}
const state = {
  ...rehydrate(normalize(fromJSON(getRaw(key), null) ?? legacyState())),
  taskSearch: '', taskGroup: 'all', taskPage: 0, referenceSearch: ''
};
function snapshot() {
  return { read: [...state.read], solved: [...state.solved], checklist: [...state.checklist], libraryRead: [...state.libraryRead], drafts: state.drafts };
}
function save() {
  try {
    localStorage.setItem(key, JSON.stringify(snapshot()));
  } catch {
    if (!storageWarning) notify('Хранилище браузера недоступно или переполнено. Скачай резервную копию.');
    storageWarning = true;
  }
}
function notify(text) {
  clearTimeout(toastTimer);
  toast.textContent = text;
  toast.hidden = false;
  toastTimer = setTimeout(() => { toast.hidden = true; }, 4800);
}

const indexPages = {
  home, program, practice, checks: checksPage, projects: projectsPage, sandbox, reference, progress
};
const detailPages = {
  unit: [route, unitPage, 'program'],
  lesson: [courseLessons, lessonPage, 'program'],
  task: [[...byTask.values()], taskPage, 'practice'],
  check: [[...checkpoints, ...cumulativeCheckpoints], checkPage, 'checks'],
  project: [cases, projectPage, 'projects'],
  reading: [libraryLessons, libraryPage, 'reference']
};

function currentPage() {
  const [routeId, id] = (location.hash.slice(1) || 'home').split('/');
  if (Object.hasOwn(indexPages, routeId)) return { host: routeId, render: () => indexPages[routeId](state) };
  if (Object.hasOwn(detailPages, routeId)) {
    const [items, view, navId] = detailPages[routeId];
    const item = items.find(item => item.id === id);
    if (item) {
      const host = routeId === 'task' ? ({ check: 'checks', project: 'projects' }[item.category] ?? navId) : navId;
      return { host, render: () => view(item, state) };
    }
  }
  return { host: 'home', render: () => '<div class="panel empty"><h1>Страница не найдена</h1><a href="#home">Вернуться к курсу</a></div>' };
}

function draw({ top = false } = {}) {
  const page = currentPage();
  sidebar.innerHTML = shell(page.host, state);
  document.querySelector('#topbar').innerHTML = header(page.host);
  content.innerHTML = page.render();
  if (top) {
    document.body.classList.remove('show-menu');
    window.scrollTo(0, 0);
    content.focus({ preventScroll: true });
  }
}
function refreshNav() {
  sidebar.innerHTML = shell(currentPage().host, state);
}

function showMenu(open) {
  document.body.classList.toggle('show-menu', open);
  document.querySelector('.mobile-menu')?.setAttribute('aria-expanded', String(open));
}

let worker = null;
let pending = null;
let requestId = 0;
function resetWorker() {
  worker?.terminate();
  worker = null;
}

function request(sql, taskId) {
  if (pending) return Promise.reject(new Error('Дождись завершения другого запроса.'));
  return new Promise((resolve, reject) => {
    try {
      if (!worker) worker = new Worker(new URL('./engine-worker.js', import.meta.url), { type: 'module' });
      const id = ++requestId;
      const finish = (callback, argument) => {
        if (pending !== id) return;
        clearTimeout(timeout);
        pending = null;
        callback(argument);
      };
      const timeout = setTimeout(() => {
        resetWorker();
        finish(reject, new Error('Выполнение остановлено по времени. Сократи запрос или проверь условие соединения.'));
      }, 22000);
      pending = id;
      worker.onmessage = ({ data }) => {
        if (data.id !== id) return;
        if (data.error) finish(reject, Object.assign(new Error(data.error), { code: data.code }));
        else finish(resolve, data);
      };
      worker.onerror = () => {
        resetWorker();
        finish(reject, new Error('Учебный PostgreSQL не загрузился. Повтори запуск или обнови страницу.'));
      };
      try {
        worker.postMessage({ sql, taskId, id });
      } catch (error) {
        resetWorker();
        finish(reject, error);
      }
    } catch (error) {
      reject(error);
    }
  });
}

const sqlErrors = {
  '42601': 'Синтаксис. Проверь запятые, кавычки, скобки и порядок частей запроса.',
  '42703': 'Не найден столбец. Сверь имя со схемой и укажи псевдоним таблицы.',
  '42P01': 'Не найдена таблица или CTE. Проверь имя и область видимости.',
  '42702': 'Столбец существует в нескольких источниках. Укажи псевдоним таблицы.',
  '42803': 'Группировка. Поле без агрегата должно соответствовать уровню GROUP BY.',
  '22012': 'Деление на ноль. Проверь знаменатель и обработку через NULLIF.'
};

async function runEditor(host) {
  const button = host.querySelector('[data-action="run"]');
  if (button.disabled) return;
  const field = host.querySelector('textarea');
  const output = host.querySelector('.query-output');
  const taskId = host.dataset.task;
  button.disabled = true;
  host.setAttribute('aria-busy', 'true');
  output.innerHTML = '<div class="query-status">Выполняем запрос… При первом запуске загружается PostgreSQL.</div>';
  try {
    const outcome = await request(field.value, taskId);
    if (outcome.passed && taskId) {
      state.solved.add(taskId);
      save();
      refreshNav();
      const task = byTask.get(taskId);
      const locked = content.querySelector('#solution-locked');
      if (task.category === 'check' && host.isConnected && locked) {
        locked.outerHTML = '<details class="panel" id="solution"><summary>Разбор решения</summary><p>Один из способов решения.</p>' + codeBlock(task.solution) + '</details>';
      }
    }
    const feedback = taskId ? outcome.passed
      ? '<div class="query-feedback success">' + icon('check', 18) + '<div><strong>Задание зачтено</strong><p>' + (byTask.get(taskId).variant ? 'Результат верен на обоих наборах данных.' : 'Результат соответствует условию.') + '</p></div></div>'
      : '<div class="query-feedback warning"><div><strong>Результат отличается</strong><p>' + esc(outcome.feedback) + '</p></div></div>' : '';
    output.innerHTML = feedback + resultTable(outcome.result, outcome.elapsed);
  } catch (error) {
    output.innerHTML = '<div class="query-feedback warning"><div><strong>' +
      (error.code ? 'Ошибка PostgreSQL' : 'Запуск остановлен') + '</strong><p>' + esc(error.message) + '</p>' +
      (sqlErrors[error.code] ? '<p>' + esc(sqlErrors[error.code]) + '</p>' : '') + '</div></div>';
  } finally {
    button.disabled = false;
    host.removeAttribute('aria-busy');
  }
}

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function exportProject(id) {
  const project = cases.find(item => item.id === id);
  const items = project.tasks.map(item => [
    '### ' + item.title,
    'Статус: ' + (state.solved.has(item.id) ? 'зачтено' : 'в работе'),
    state.drafts['task-' + item.id] ? '````sql\n' + state.drafts['task-' + item.id] + '\n````' : 'Запрос не сохранён.'
  ].join('\n\n'));
  const text = [
    '# ' + project.title, project.context, '## SQL', ...items, '## Записка',
    state.drafts['project-note-' + id] || 'Записка ещё не заполнена.',
    '## Критерии сдачи',
    ...project.deliverables.map((text, i) => '- [' + (state.checklist.has('case-' + id + '-' + i) ? 'x' : ' ') + '] ' + text)
  ].join('\n\n');
  download(id + '.md', text, 'text/markdown;charset=utf-8');
}

document.body.insertAdjacentHTML('beforeend', searchDialog());
const dialog = document.querySelector('#search-dialog');
const commands = {
  menu() { showMenu(!document.body.classList.contains('show-menu')); },
  search() { if (!dialog.open) dialog.showModal(); },
  'close-search'() { dialog.close(); },
  run(button) { void runEditor(button.closest('[data-editor]')); },
  read(button) {
    const id = button.dataset.id;
    if (state.read.has(id)) state.read.delete(id); else state.read.add(id);
    const read = state.read.has(id);
    button.innerHTML = icon('check', 17) + (read ? 'Урок прочитан' : 'Отметить как прочитанный');
    button.className = 'button ' + (read ? 'soft-success' : 'secondary');
    button.setAttribute('aria-pressed', String(read));
    save();
    refreshNav();
    const rail = content.querySelector('.lesson-nav a[aria-current="page"] .completion');
    if (rail) {
      rail.classList.toggle('done', read);
      rail.innerHTML = read ? icon('check', 14) : '';
      rail.setAttribute('aria-label', read ? 'Готово' : 'Ожидает');
    }
  },
  random() {
    const unsolved = variants.filter(item => !state.solved.has(item.id));
    const pool = unsolved.length ? unsolved : variants;
    location.hash = 'task/' + pool[Math.floor(Math.random() * pool.length)].id;
  },
  page(button) {
    state.taskPage = Number(button.dataset.page);
    document.querySelector('#task-results').innerHTML = practiceResults(state);
    document.querySelector('#task-search').focus();
    document.querySelector('.filter-panel').scrollIntoView({ block: 'nearest' });
  },
  sample() {
    const field = document.querySelector('#sql-sandbox');
    field.value = "WITH summary AS (\n  SELECT status, COUNT(*) AS order_count\n  FROM orders GROUP BY status\n)\nSELECT * FROM summary ORDER BY order_count DESC, status;";
    state.drafts.sandbox = field.value;
    save();
    field.focus();
  },
  backup() {
    download('sql-praktikum-progress.json', JSON.stringify({ format: backupFormat, version: 1, data: snapshot() }, null, 2), 'application/json');
  },
  import() { document.querySelector('#import-file').click(); },
  'project-export'(button) { exportProject(button.dataset.id); }
};

document.addEventListener('click', event => {
  const target = event.target.closest('[data-action]');
  if (target && Object.hasOwn(commands, target.dataset.action)) commands[target.dataset.action](target);
  if (event.target.closest('.sidebar a')) showMenu(false);
  if (dialog.open && event.target.closest('a[href^="#"]')) dialog.close();
  if (event.target === dialog) dialog.close();
  if (event.target.closest('a[href="#content"]')) {
    event.preventDefault();
    content.focus();
  }
});
document.addEventListener('input', event => {
  const target = event.target;
  if (target.matches('[data-draft]')) {
    state.drafts[target.dataset.draft] = target.value;
    save();
  }
  if (target.id === 'task-search') {
    state.taskSearch = target.value;
    state.taskPage = 0;
    document.querySelector('#task-results').innerHTML = practiceResults(state);
  }
  if (target.id === 'reference-search') {
    state.referenceSearch = target.value;
    document.querySelector('#reference-results').innerHTML = referenceResults(target.value);
  }
  if (target.id === 'global-search') document.querySelector('#global-results').innerHTML = searchResults(target.value);
});
document.addEventListener('change', async event => {
  const field = event.target;
  if (field.matches('[data-check-item]')) {
    const id = field.dataset.checkItem;
    if (field.checked) state.checklist.add(id); else state.checklist.delete(id);
    save();
  }
  if (field.id === 'task-group') {
    state.taskGroup = field.value;
    state.taskPage = 0;
    document.querySelector('#task-results').innerHTML = practiceResults(state);
  }
  if (field.id === 'import-file' && field.files.length) {
    try {
      const file = field.files[0];
      if (file.size > 4_000_000) throw new Error('файл больше 4 МБ');
      const payload = JSON.parse(await file.text());
      let restored;
      if (payload?.format === OLD_FORMAT) {
        const { storage } = parseBackup(payload);
        restored = legacyState(name => storage[name]);
      } else {
        if (payload?.format !== backupFormat || payload.version !== 1 || !Array.isArray(payload.data?.solved) || !Array.isArray(payload.data?.read)) {
          throw new Error('формат резервной копии не поддерживается');
        }
        restored = normalize(payload.data);
      }
      if (!window.confirm('Заменить текущий прогресс данными из этой копии?')) return;
      localStorage.setItem(key, JSON.stringify(restored));
      Object.assign(state, rehydrate(restored));
      draw();
      notify('Прогресс восстановлен.');
    } catch (error) {
      notify('Импорт не выполнен: ' + error.message);
    } finally {
      field.value = '';
    }
  }
});
document.addEventListener('keydown', event => {
  const modified = event.ctrlKey || event.metaKey;
  if (modified && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    if (dialog.open) dialog.close(); else dialog.showModal();
  }
  if (modified && event.key === 'Enter' && event.target.matches('[data-editor] textarea')) {
    event.preventDefault();
    void runEditor(event.target.closest('[data-editor]'));
  }
  if (event.key === 'Escape' && document.body.classList.contains('show-menu')) {
    showMenu(false);
    document.querySelector('.mobile-menu')?.focus();
  }
});
window.addEventListener('hashchange', () => draw({ top: true }));
matchMedia('(max-width: 980px)').addEventListener('change', event => { if (!event.matches) showMenu(false); });
draw();
