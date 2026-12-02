import { projects as legacyProjects } from './data/projects.js';

const task = (id, title, prompt, solution, hint) =>
  ({ id, title, prompt, solution, hint, mode: 'select', strictNames: false, orderMatters: true, variant: true });

const contracts = {
  'ecommerce-monthly-net-revenue': 'В этой карточке продажи имеют статусы delivered, shipped или refunded.',
  'ecommerce-cohort-retention': 'Используй delivered и shipped. Выведи месяц когорты, возраст 0–2, размер, активность и процент с двумя знаками. Покажи только пары с активностью, по месяцу и возрасту.',
  'ecommerce-repeat-customers': 'Используй delivered и shipped. Выведи канал привлечения и три показателя, процент округли до двух знаков. Сортируй по каналу.',
  'delivery-sla-by-store': 'Завершённые статусы: delivered и refunded. Бери первые отметки created и delivered. SLA — до 144 часов включительно. Начни со столбца названия магазина, затем число доставок, число в SLA, процент с двумя знаками. Сортируй по названию.',
  'delivery-percentiles-by-store': 'Завершённые статусы: delivered и refunded. Бери первые отметки каждого этапа. Часы округляй до двух знаков. Начни с названия магазина, затем число доставок, медиана и P90 общего времени, медиана и P90 после отправки. Сортируй по названию.',
  'delivery-cancellations-by-channel': 'Сначала выведи название магазина и канал, затем три показателя. Процент округли до двух знаков. Сортируй по названию магазина, затем по каналу.',
  'product-session-funnel': 'В этой карточке сравни время первого события каждого этапа. Порядок: page_view, product_view, add_to_cart, checkout_started, purchase. Выведи общее число сессий, пять счётчиков и четыре процента перехода с двумя знаками.',
  'product-monthly-active-users': 'Порядок столбцов: месяц, активные, возвращающиеся, процент с двумя знаками. Сортируй по месяцу.',
  'product-cohort-retention': 'Показывай пары когорты и возраста с активностью. Назови возраст 0–2. Выведи месяц когорты, возраст, размер, активность, процент с двумя знаками. Сортируй по месяцу и возрасту.'
};

const extensions = {
  ecommerce: {
    icon: 'bag', color: 'violet', deliverables: [
      'SQL-файл со сводками по месяцам и каналам, когортами и проверками. Зафиксируй определение состоявшейся продажи отдельно для каждой исторической карточки.',
      'Таблица сверок: валовая сумма, возвраты, нетто. Один месяц сравни с детализацией заказов.',
      'Записка коммерческому директору: два численных наблюдения, одно ограничение и следующая проверка.'
    ],
    extra: [
      task('ecom-clean-channel', 'Разложение чистой выручки по каналам', 'За 2025 год выведи канал, валовую выручку, возвраты и чистую выручку. Здесь состоявшиеся продажи — delivered и refunded. Отсортируй по убыванию net, затем по каналу.',
        "WITH completed AS (SELECT sales_channel,total_amount,refund_amount FROM analytics_orders WHERE status IN ('delivered','refunded') AND created_at>=TIMESTAMP '2025-01-01' AND created_at<TIMESTAMP '2026-01-01') SELECT sales_channel,SUM(total_amount) AS gross,SUM(refund_amount) AS refunds,SUM(total_amount-refund_amount) AS net FROM completed GROUP BY sales_channel ORDER BY net DESC,sales_channel",
        'Валовая сумма минус возвраты должна совпасть с нетто в каждой группе.'),
      task('ecom-top-categories', 'Что покупают вместе с выручкой', 'Для каждого канала выведи по две категории с наибольшей валовой стоимостью товарных позиций доставленных заказов за 2025. При равной стоимости раньше категория по алфавиту. Столбцы: канал, категория, стоимость, место. Сортируй по каналу и месту.',
        "WITH summary AS (SELECT o.sales_channel,p.category,SUM(i.quantity*i.unit_price) AS gross FROM analytics_orders o JOIN analytics_order_items i USING(order_id) JOIN products p USING(product_id) WHERE o.status='delivered' AND o.created_at>=TIMESTAMP '2025-01-01' AND o.created_at<TIMESTAMP '2026-01-01' GROUP BY o.sales_channel,p.category), ranked AS (SELECT *,ROW_NUMBER() OVER(PARTITION BY sales_channel ORDER BY gross DESC,category) AS place FROM summary) SELECT * FROM ranked WHERE place<=2 ORDER BY sales_channel,place",
        'Окно должно ранжировать агрегированные категории.'),
      task('ecom-audit', 'Проверка суммы заказа', 'Выведи ID и разницу «сумма заказа минус стоимость позиций» для заказов января 2025 года с ненулевой разницей, по ID. При отсутствии позиций их сумма 0.',
        "WITH costs AS (SELECT order_id,SUM(quantity*unit_price) AS lines FROM analytics_order_items GROUP BY order_id), audits AS (SELECT o.order_id,o.total_amount-COALESCE(c.lines,0) AS gap FROM analytics_orders o LEFT JOIN costs c USING(order_id) WHERE o.created_at>=TIMESTAMP '2025-01-01' AND o.created_at<TIMESTAMP '2025-02-01') SELECT order_id,gap FROM audits WHERE gap<>0 ORDER BY order_id",
        'Пустой результат базовой сверки может быть правильным. Проверь изменённые данные.')
    ]
  },
  delivery: {
    icon: 'clock', color: 'amber', deliverables: [
      'SQL по срокам, SLA, отменам и качеству событий. Укажи используемые даты и порог SLA.',
      'График доли просрочки по месяцам и таблица с объёмами. Покажи, где у выборки мало наблюдений.',
      'Записка операционной команде с двумя наблюдениями и одной гипотезой, которую можно проверить.'
    ],
    extra: [
      task('delivery-duplicate', 'Качество событий доставки', 'По заказам с более чем одним событием delivered выведи ID, количество таких событий и дату-время первого delivered. Сортируй по ID.',
        "SELECT order_id,COUNT(*) AS delivery_events,MIN(event_at) AS first_delivery FROM analytics_order_events WHERE event_type='delivered' GROUP BY order_id HAVING COUNT(*)>1 ORDER BY order_id",
        'У одного заказа в источнике может быть повтор этапа.'),
      task('delivery-missing', 'Заказ закрыт без события', 'Для статусов delivered и refunded найди заказы без события delivered. Покажи ID и статус по ID.',
        "SELECT o.order_id,o.status FROM analytics_orders o WHERE o.status IN ('delivered','refunded') AND NOT EXISTS (SELECT 1 FROM analytics_order_events e WHERE e.order_id=o.order_id AND e.event_type='delivered') ORDER BY o.order_id",
        'Сравни бизнес-статус с наличием события, сохрани зерно заказа.'),
      task('delivery-monthly', 'Сезонность просрочки', 'Для заказов, созданных в 2025 году, возьми первую отметку delivered каждого заказа с таким событием. Выведи месяц создания, число доставленных, число доставок строго дольше шести суток от создания, долю просрочки в процентах с двумя знаками. Месяцы с доставками по порядку.',
        "WITH first_delivery AS (SELECT order_id,MIN(event_at) AS delivered_at FROM analytics_order_events WHERE event_type='delivered' GROUP BY order_id), elapsed AS (SELECT DATE_TRUNC('month',o.created_at)::date AS month,d.delivered_at-o.created_at AS duration FROM analytics_orders o JOIN first_delivery d USING(order_id) WHERE o.created_at>=TIMESTAMP '2025-01-01' AND o.created_at<TIMESTAMP '2026-01-01') SELECT month,COUNT(*) AS delivered,COUNT(*) FILTER(WHERE duration>INTERVAL '6 days') AS late,ROUND(100.0*COUNT(*) FILTER(WHERE duration>INTERVAL '6 days')/COUNT(*),2) AS late_pct FROM elapsed GROUP BY month ORDER BY month",
        'Фиксируй первую отметку до соединения. Граница «строго дольше» не включает ровно шесть суток.')
    ]
  },
  product: {
    icon: 'activity', color: 'cyan', deliverables: [
      'SQL по воронке и активности. Определи отдельно пользователя, сессию и событие, опиши правила дедупликации.',
      'Таблица переходов с базой каждого процента и сравнение сегментов по объёму.',
      'Рекомендация продуктовой команде: где искать проблему и какие данные потребуются для проверки.'
    ],
    extra: [
      task('product-conversion', 'Конверсия по источнику привлечения', 'По каналам привлечения клиента покажи канал, число сессий с page_view и число таких сессий с purchase, где важен только факт этапов. Клиентов без стартовых сессий не считай. Сортируй по каналу.',
        "WITH s AS (SELECT customer_id,session_id,BOOL_OR(event_type='page_view') AS started,BOOL_OR(event_type='purchase') AS bought FROM product_events GROUP BY customer_id,session_id) SELECT c.acquisition_channel,COUNT(*) AS sessions,COUNT(*) FILTER(WHERE s.bought) AS purchases FROM s JOIN analytics_customers c USING(customer_id) WHERE s.started GROUP BY c.acquisition_channel ORDER BY c.acquisition_channel",
        'Сначала агрегируй события до сессии, потом присоединяй канал клиента.'),
      task('product-returning', 'Доля активных, которых уже видели', 'Выведи по месяцам месяц, число активных клиентов и число клиентов, у которых ранее уже был page_view в другом месяце. Активность — page_view, одна строка на клиента и месяц. Порядок хронологический.',
        "WITH activity AS (SELECT DISTINCT customer_id,DATE_TRUNC('month',event_at)::date AS month FROM product_events WHERE event_type='page_view'), firsts AS (SELECT customer_id,MIN(month) AS first_month FROM activity GROUP BY customer_id) SELECT a.month,COUNT(*) AS active,COUNT(*) FILTER(WHERE a.month>f.first_month) AS returning FROM activity a JOIN firsts f USING(customer_id) GROUP BY a.month ORDER BY a.month",
        'Фиксируй первый месяц клиента на всей истории.'),
      task('product-largest-drop', 'Самое слабое звено воронки', 'По товарам выведи ID, число сессий с просмотром товара, число таких сессий с корзиной и процент перехода с двумя знаками. Покажи пять товаров с минимум десятью просмотренными сессиями. Порядок: от меньшего округлённого процента к большему, затем по ID.',
        "WITH session_product AS (SELECT product_id,session_id,BOOL_OR(event_type='product_view') AS viewed,BOOL_OR(event_type='add_to_cart') AS cart FROM product_events GROUP BY product_id,session_id) SELECT product_id,COUNT(*) AS views,COUNT(*) FILTER(WHERE cart) AS carts,ROUND(100.0*COUNT(*) FILTER(WHERE cart)/COUNT(*),2) AS conversion FROM session_product WHERE viewed GROUP BY product_id HAVING COUNT(*)>=10 ORDER BY conversion,product_id LIMIT 5",
        'Порог проверяет число просмотренных сессий после группировки.')
    ]
  }
};

const biProject = {
  id: 'metabase-sales', title: 'Дашборд коммерческого директора',
  subtitle: 'Итоговый проект · SQL + Metabase', icon: 'dashboard', color: 'pink',
  level: 'Итоговый', context: 'Коммерческий директор каждую неделю проверяет результаты магазина. Нужен один экран, на котором видно итог продаж, динамику, разрез по каналам и причины расхождений.',
  objective: 'Собери дашборд на учебном PostgreSQL. Зафиксируй единую логику чистой выручки и подготовь воспроизводимую сверку для коллеги.',
  dataset: 'analytics_orders, analytics_order_items и stores. История 2023–2025 годов, расчёты проекта — за 2025 год. Состоявшиеся продажи: delivered или refunded.',
  deliverables: [
    'Сохранённые Metabase Questions, модель Completed sales и дашборд. Карточки: выручка, продажи по месяцам, каналы, таблица сверки. Оставь период и канал доступными зрителю.',
    'SQL для карточек и независимой сверки. Используй CTE, типизированные границы даты и оконное сравнение. Для диапазона дат и канала привяжи Field Filters к исходным полям.',
    'Пять проверок: фильтры пустые, отдельно период, отдельно канал, оба вместе, пустой период. Для марта 2025 года и канала web запиши SQL-результат и значение карточки.',
    'Портфолио: скриншот дашборда, SQL-файлы, паспорт метрики, краткая записка с двумя числами, ограничением и планом проверки гипотезы.'
  ],
  wrapUp: {
    title: 'Приёмка с бизнесом',
    limitation: 'Учебные данные синтетические и не содержат расходов, маржи или экспериментальных групп. Выводы об окупаемости и причинности требуют других данных.',
    notePrompt: 'В одном абзаце ответь, что изменилось и в каком масштабе. Во втором объясни, какой разрез проверил. В третьем предложи следующий шаг и опиши ограничение.'
  },
  tasks: [
    task('mb-kpi', 'Сверка KPI', 'Выведи одну строку за 2025 год: количество состоявшихся продаж (delivered или refunded), чистая выручка и средний чек по этой выручке, округлённый до двух знаков.',
      "WITH completed AS (SELECT total_amount-refund_amount AS net FROM analytics_orders WHERE status IN ('delivered','refunded') AND created_at>=TIMESTAMP '2025-01-01' AND created_at<TIMESTAMP '2026-01-01') SELECT COUNT(*) AS sales,SUM(net) AS revenue,ROUND(AVG(net),2) AS avg_check FROM completed",
      'Все три метрики должны читать одну выборку продаж.'),
    task('mb-months', 'Тренд и предыдущий месяц', 'Выведи каждый месяц 2025 года, чистую выручку состоявшихся продаж (delivered или refunded) и разницу к предыдущему календарному месяцу. Пустые месяцы — ноль, у первого месяца разница NULL. Сортируй по месяцу.',
      "WITH cal AS (SELECT d::date AS month FROM generate_series(DATE '2025-01-01',DATE '2025-12-01',INTERVAL '1 month') g(d)), monthly AS (SELECT DATE_TRUNC('month',created_at)::date AS month,SUM(total_amount-refund_amount) AS net FROM analytics_orders WHERE status IN ('delivered','refunded') AND created_at>=TIMESTAMP '2025-01-01' AND created_at<TIMESTAMP '2026-01-01' GROUP BY 1), series AS (SELECT month,COALESCE(net,0) AS net FROM cal LEFT JOIN monthly USING(month)) SELECT month,net,net-LAG(net) OVER(ORDER BY month) AS delta FROM series ORDER BY month",
      'Календарь удерживает пустые месяцы и даёт корректный LAG.'),
    task('mb-filter-case', 'Оба фильтра одновременно', 'Для канала web и марта 2025 года посчитай одной строкой число состоявшихся продаж (delivered или refunded) и чистую выручку. В Metabase проверь ту же комбинацию.',
      "SELECT COUNT(*) AS sales,SUM(total_amount-refund_amount) AS net FROM analytics_orders WHERE status IN ('delivered','refunded') AND sales_channel='web' AND created_at>=TIMESTAMP '2025-03-01' AND created_at<TIMESTAMP '2025-04-01'",
      'Это независимая проверка с фиксированными границами без переменных Metabase.'),
    task('mb-review', 'Лидер продаж в каждом месяце', 'За каждый месяц 2025 года с продажами покажи месяц, канал-лидер и его чистую выручку. Продажи: delivered или refunded. При равной выручке выбери канал раньше по алфавиту. Порядок по месяцу.',
      "WITH monthly AS (SELECT DATE_TRUNC('month',created_at)::date AS month,sales_channel,SUM(total_amount-refund_amount) AS net FROM analytics_orders WHERE status IN ('delivered','refunded') AND created_at>=TIMESTAMP '2025-01-01' AND created_at<TIMESTAMP '2026-01-01' GROUP BY 1,2), ranked AS (SELECT *,ROW_NUMBER() OVER(PARTITION BY month ORDER BY net DESC,sales_channel) AS rn FROM monthly) SELECT month,sales_channel,net FROM ranked WHERE rn=1 ORDER BY month",
      'Сначала одна строка на месяц и канал, потом выбор победителя внутри месяца.')
  ]
};

export const cases = [
  ...legacyProjects.map(project => ({
    ...project,
    ...extensions[project.id],
    tasks: [
      ...project.tasks.map(item => ({
        ...item, mode: 'select', strictNames: false, variant: true,
        prompt: [item.brief, item.conditions, item.expected, contracts[item.id]].filter(Boolean).join(' '),
        hint: Array.isArray(item.hints) ? item.hints[0] : item.hint
      })),
      ...extensions[project.id].extra
    ]
  })),
  biProject
];

export const exitCriteria = [
  'Могу написать запрос для незнакомого отчёта, объяснить зерно результата и вывести пограничные случаи.',
  'Прошёл SQL-экзамен самостоятельно и могу объяснить, почему мой знаменатель и число строк верны.',
  'Собрал дашборд Metabase, проверил связанные фильтры и сверил результаты независимым SQL.',
  'Могу показать проект с SQL, источником данных, паспортом метрики, скриншотом и коротким выводом.'
];
