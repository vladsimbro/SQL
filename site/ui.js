const paths = {
  home: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  book: '<path d="M12 7c-2-2-5-3-9-3v14c4 0 7 1 9 2 2-1 5-2 9-2V4c-4 0-7 1-9 3v13"/>',
  terminal: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="m7 9 3 3-3 3m6 0h4"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  clipboard: '<rect x="5" y="5" width="14" height="16" rx="2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="m9 14 2 2 4-4"/>',
  bag: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M3 12c4 3 14 3 18 0"/>',
  database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v7c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12v7c0 1.7 3.6 3 8 3s8-1.3 8-3v-7"/>',
  chart: '<path d="M4 4v16h16M8 16v-3m4 3V9m4 7V6"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
  filter: '<path d="M3 5h18l-7 8v5l-4 2v-7z"/>',
  join: '<circle cx="9" cy="12" r="6"/><circle cx="15" cy="12" r="6"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5zm-9 9 9 5 9-5m-18 4 9 5 9-5"/>',
  window: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18m-12 0v11m4-4 2-3 3 2"/>',
  dashboard: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18m-12 0v11m4-5 2-2 3 3"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  play: '<path d="m8 5 11 7-11 7z" fill="currentColor" stroke="none"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 5v2"/>',
  bulb: '<path d="M9 18v-1a6 6 0 1 1 6 0v1m-6 3h6m-6-3h6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  activity: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  code: '<path d="m8 6-6 6 6 6m8-12 6 6-6 6m-2-15-4 18"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  upload: '<path d="M12 15V3m-5 5 5-5 5 5M4 16v4h16v-4"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  dots: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>'
};

export function icon(name, size = 20) {
  return '<svg aria-hidden="true" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + (paths[name] || paths.book) + '</svg>';
}

export const esc = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const keywords = /(--[^\n]*|'(?:''|[^'])*'|\b(?:SELECT|FROM|WHERE|WITH|AS|IN|GROUP BY|ORDER BY|LIMIT|SUM|COUNT|AVG|ROUND|BETWEEN|AND|OR|DESC|PARTITION BY|OVER|LEFT JOIN|JOIN|ON|COALESCE|ROW_NUMBER|CASE|WHEN|THEN|ELSE|END|HAVING|NULL|FILTER|LAG|DISTINCT|EXISTS|INTERVAL|DATE|EXPLAIN)\b)/gi;
export function sqlColor(sql) {
  return sql.split(keywords).map((part, index) => {
    if (index % 2 === 0) return esc(part);
    const cls = part.startsWith('--') ? 'comment' : part.startsWith("'") ? 'literal' : 'keyword';
    return '<span class="' + cls + '">' + esc(part) + '</span>';
  }).join('');
}
export const link = (href, label, cls = 'button secondary', glyph = '') =>
  '<a class="' + cls + '" href="' + href + '">' + (glyph ? icon(glyph, 17) : '') + esc(label) + '</a>';
export const action = (name, label, cls = 'button secondary', glyph = '', data = '') =>
  '<button type="button" class="' + cls + '" data-action="' + name + '" ' + data + '>' + (glyph ? icon(glyph, 17) : '') + esc(label) + '</button>';
export const chip = text => '<span class="chip">' + esc(text) + '</span>';
export const topics = items => '<div class="chips">' + items.map(chip).join('') + '</div>';
export const colorIcon = (name, color) => '<span class="color-icon ' + color + '">' + icon(name) + '</span>';
export const sectionHead = (title, text = '', extra = '') =>
  '<div class="section-head"><div><h2>' + esc(title) + '</h2>' + (text ? '<p>' + esc(text) + '</p>' : '') + '</div>' + extra + '</div>';
export const pageHead = (label, title, lead, extra = '') =>
  '<div class="page-head"><div>' + (label ? '<div class="eyebrow">' + esc(label) + '</div>' : '') + '<h1>' + esc(title) + '</h1><p>' + esc(lead) + '</p></div>' + extra + '</div>';
export const pairs = links => '<ul class="resource-links">' + links.map(([title, url]) =>
  '<li><a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(title) + '</a></li>').join('') + '</ul>';
export const checkmark = done => '<span class="completion ' + (done ? 'done' : '') + '" aria-label="' + (done ? 'Готово' : 'Ожидает') + '">' + (done ? icon('check', 14) : '') + '</span>';
export const meter = (value, label) => '<div class="meter" role="progressbar" aria-label="' + esc(label) + '" aria-valuenow="' + value + '" aria-valuemin="0" aria-valuemax="100"><span style="width:' + value + '%"></span></div>';
export const codeBlock = (sql, cls = '') => '<pre class="code-block ' + cls + '"><code>' + sqlColor(sql) + '</code></pre>';
export const list = (items, tag = 'ol') => '<' + tag + ' class="reading-list">' + items.map(text => '<li>' + esc(text) + '</li>').join('') + '</' + tag + '>';
