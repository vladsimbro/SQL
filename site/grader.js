import { readOnlyQueryKeyword, firstSqlKeyword, explainStatementKeyword, explainStatementBody, skipSqlTrivia, splitStatements } from './data/sql-utils.js';

const numericOids = new Set([20, 21, 23, 26, 700, 701, 1700]);
const queryOptions = { rowMode: 'array' };
const allowedRead = new Set(['SELECT', 'VALUES', 'TABLE', 'SHOW']);

export const readKeyword = sql => {
  const keyword = readOnlyQueryKeyword(sql);
  if (allowedRead.has(keyword)) return keyword;
  if (keyword === 'EXPLAIN' && allowedRead.has(explainStatementKeyword(sql))) return keyword;
  return '';
};

function stableCell(value, numeric) {
  if (value === null) return null;
  if (numeric) {
    let normalized = String(value).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
    if (normalized === '-0') normalized = '0';
    return ['number', normalized];
  }
  if (value instanceof Date) return ['date', value.toISOString()];
  if (typeof value === 'bigint') return ['integer', String(value)];
  if (ArrayBuffer.isView(value)) return ['bytes', [...value]];
  if (Array.isArray(value)) return value.map(value => stableCell(value, false));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, stableCell(value[key], false)]));
  }
  return value;
}

export function compare(actual, expected, task) {
  const actualNames = actual.fields.map(field => field.name);
  const expectedNames = expected.fields.map(field => field.name);
  if (actualNames.length !== expectedNames.length) {
    return 'Нужно столбцов: ' + expectedNames.length + '. В результате: ' + actualNames.length + '.';
  }
  let actualOrder = actualNames.map((_, index) => index);
  if (task.strictNames) {
    actualOrder = expectedNames.map(name => actualNames.indexOf(name));
    if (actualOrder.includes(-1) || new Set(actualOrder).size !== actualOrder.length) {
      return 'Ожидаемые имена столбцов: ' + expectedNames.join(', ') + '. При необходимости используй AS.';
    }
  }
  if (actual.rows.length !== expected.rows.length) {
    return 'Ожидается строк: ' + expected.rows.length + '. В результате: ' + actual.rows.length + '. Проверь фильтры, дубли и зерно.';
  }
  const signatures = (result, order) => result.rows.map(row => JSON.stringify(order.map(i =>
    stableCell(row[i], numericOids.has(result.fields[i].dataTypeID))
  )));
  const received = signatures(actual, actualOrder);
  const wanted = signatures(expected, expectedNames.map((_, index) => index));
  if (!task.orderMatters) {
    received.sort();
    wanted.sort();
  }
  return received.every((value, index) => value === wanted[index]) ? ''
    : 'В таблице отличаются значения, типы или порядок. Сверь условие и вычисления на одной строке.';
}

export function oneStatement(sql) {
  const parts = splitStatements(sql).filter(part => firstSqlKeyword(part));
  if (!parts.length) throw new Error('Введи SQL-запрос.');
  if (parts.length !== 1) throw new Error('Для этой задачи нужен один SQL-запрос.');
  return parts[0];
}

export async function readonly(db, sql) {
  if (!readKeyword(sql)) throw new Error('Этот режим принимает SELECT, WITH … SELECT, VALUES, TABLE, SHOW и EXPLAIN по читающему запросу.');
  await db.exec('BEGIN READ ONLY');
  try {
    return await db.query(sql, [], queryOptions);
  } finally {
    await db.exec('ROLLBACK');
  }
}

export async function gradeRead(db, sql, task, expected) {
  if (task.mode === 'explain') {
    if (readKeyword(sql) !== 'EXPLAIN') throw new Error('Добавь EXPLAIN перед читающим запросом.');
    const body = explainStatementBody(sql);
    const statement = 'EXPLAIN ' + body.slice(skipSqlTrivia(body));
    if ((task.requiredPatterns || []).some(pattern => !new RegExp(pattern, 'i').test(statement))) {
      throw new Error(task.requirementsMessage || 'Проверь таблицу, столбцы и условия в исходном запросе.');
    }
    return { result: await readonly(db, sql), feedback: '' };
  }
  if (readOnlyQueryKeyword(sql) !== 'SELECT') throw new Error('Для зачёта нужен SELECT или WITH … SELECT.');
  const result = await readonly(db, sql);
  const feedback = compare(result, expected || await readonly(db, oneStatement(task.solution)), task);
  return { result, feedback };
}

export async function observeMutation(createDatabase, sql, task) {
  const parts = splitStatements(sql).filter(part => firstSqlKeyword(part));
  if (!parts.length) throw new Error('Введи SQL-команды.');
  if (task.mode === 'mutation' && parts.some(part => !['INSERT', 'UPDATE', 'DELETE', 'CREATE', 'ALTER', 'DROP', 'MERGE'].includes(firstSqlKeyword(part)))) {
    throw new Error('В этом задании нужны команды изменения данных или структуры.');
  }
  if (task.mode === 'transaction' && (parts.length < 2 || (task.requiredPatterns || []).some(pattern => !new RegExp(pattern, 'i').test(sql)))) {
    throw new Error('Сверь команды транзакции с условием.');
  }
  const db = await createDatabase();
  try {
    await db.exec(sql);
    return await db.query(task.checkQuery, [], queryOptions);
  } finally {
    await db.close();
  }
}
