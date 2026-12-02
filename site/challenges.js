const task = (id, title, prompt, solution, hint) => ({ id, title, prompt, solution, hint, orderMatters: true, mode: 'select', strictNames: false, variant: true });

export const checkpoints = [
  {
    id: 'check-1', after: 'filter', title: 'Выгрузка для операционной команды', time: 25,
    description: 'Проверь, что умеешь читать схему, переводить условия в SQL и обрабатывать границы.',
    skills: ['SELECT', 'Фильтры', 'NULL', 'Сортировка'],
    tasks: [
      task('c1-orders', 'Заявки на проверку', 'Покажи номер, статус и сумму заказов от 1500 рублей включительно со статусами delivered или shipped. Сначала самая большая сумма, при равенстве — меньший номер заказа.',
        "SELECT order_id, status, total_amount FROM orders WHERE status IN ('delivered', 'shipped') AND total_amount >= 1500 ORDER BY total_amount DESC, order_id",
        'Включи граничное значение и перечисли допустимые статусы.'),
      task('c1-staff', 'Неназначенные заказы', 'Покажи номер и дату заказов магазина №2 без сотрудника. Выведи первым самый свежий заказ, при равенстве — больший номер.',
        "SELECT order_id, created_at FROM orders WHERE store_id = 2 AND employee_id IS NULL ORDER BY created_at DESC, order_id DESC",
        'Неизвестный сотрудник отражён значением NULL.'),
      task('c1-coverage', 'Города сети', 'Получи уникальные города клиентов, зарегистрированных с апреля по июль 2024 года включительно. Выведи один столбец и отсортируй по названию.',
        "SELECT DISTINCT city FROM customers WHERE registered_at >= DATE '2024-04-01' AND registered_at < DATE '2024-08-01' ORDER BY city",
        'Начало августа — исключающая граница.')
    ]
  },
  {
    id: 'check-2', after: 'aggregate', title: 'Сводка заказов и конверсии', time: 35,
    description: 'Согласуй отчётные группы, числители, пороги и типы результатов.',
    skills: ['WHERE', 'Агрегации', 'HAVING', 'Доли'],
    tasks: [
      task('c2-employee', 'Нагрузка сотрудников', 'Для каждого назначенного сотрудника с двумя и более заказами выведи его номер, число всех назначенных и число доставленных заказов. Сначала больше назначенных, при равенстве — меньший номер.',
        "SELECT employee_id, COUNT(*) AS assigned, COUNT(*) FILTER (WHERE status = 'delivered') AS delivered FROM orders WHERE employee_id IS NOT NULL GROUP BY employee_id HAVING COUNT(*) >= 2 ORDER BY assigned DESC, employee_id",
        'Фильтр по факту назначения работает до подсчёта, а порог — после.'),
      task('c2-mix', 'Доля дорогих доставок', 'По каждому магазину выведи ID, число доставленных и долю доставленных на сумму от 1500 рублей включительно среди доставленных в процентах с двумя знаками. Включай магазины с минимум одной доставкой. Порядок по ID.',
        "SELECT store_id, COUNT(*) AS delivered, ROUND(100.0 * COUNT(*) FILTER (WHERE total_amount >= 1500) / COUNT(*), 2) AS share_pct FROM orders WHERE status = 'delivered' GROUP BY store_id ORDER BY store_id",
        'Сначала определи базу отчёта, потом условный числитель.'),
      task('c2-check', 'Средний чек по статусам', 'Для каждого статуса с двумя заказами или больше покажи статус, минимальную сумму и средний чек с двумя знаками. Сначала больший средний чек, при равенстве — по алфавиту статусов.',
        "SELECT status, MIN(total_amount) AS min_amount, ROUND(AVG(total_amount), 2) AS avg_check FROM orders GROUP BY status HAVING COUNT(*) >= 2 ORDER BY avg_check DESC, status",
        'Порог проверяет число строк группы.')
    ]
  },
  {
    id: 'check-3', after: 'joins', title: 'Аудит сети и платежей', time: 45,
    description: 'Сохрани строки без пары, найди непокрытых клиентов и избегай повторного подсчёта.',
    skills: ['JOIN', 'Пустые группы', 'EXISTS', 'Группировка'],
    tasks: [
      task('c3-stores', 'Все филиалы в отчёте', 'Покажи ID, название магазина и число shipped-заказов по всем магазинам, в том числе с нулём. Порядок по ID магазина.',
        "SELECT s.store_id, s.store_name, COUNT(o.order_id) AS shipped FROM stores s LEFT JOIN orders o ON o.store_id = s.store_id AND o.status = 'shipped' GROUP BY s.store_id, s.store_name ORDER BY s.store_id",
        'Сохрани магазин даже без подходящей пары и считай номер найденного заказа.'),
      task('c3-missed', 'Без оплаченного заказа', 'Выведи ID, имя и город клиентов, у которых нет ни одного заказа с платежом payment_status = paid. Клиентов без заказов тоже включи. Порядок по ID клиента.',
        "SELECT c.customer_id, c.customer_name, c.city FROM customers c WHERE NOT EXISTS (SELECT 1 FROM orders o JOIN payments p ON p.order_id = o.order_id AND p.payment_status = 'paid' WHERE o.customer_id = c.customer_id) ORDER BY c.customer_id",
        'Проверь наличие пары «заказ клиента и успешный платёж».'),
      task('c3-items', 'Категории в доставках', 'Покажи категорию товара и суммарное количество единиц в доставленных заказах для каждой проданной категории. Сначала больше единиц, при равенстве — по названию категории.',
        "SELECT p.category, SUM(i.quantity) AS units FROM order_items i JOIN products p USING (product_id) JOIN orders o USING (order_id) WHERE o.status = 'delivered' GROUP BY p.category ORDER BY units DESC, p.category",
        'Зерно входа — товарная позиция, считай quantity.')
    ]
  },
  {
    id: 'check-4', after: 'cte', title: 'Месячный отчёт и сверка', time: 50,
    description: 'Сначала построй проверяемые промежуточные наборы. Учитывай отсутствующие строки и временные границы.',
    skills: ['CTE', 'Даты', 'Агрегации', 'JOIN'],
    tasks: [
      task('c4-recon', 'Расхождения по оплатам', 'Для каждого доставленного заказа покажи номер, сумму заказа и фактически оплаченную сумму, если они различаются. Суммируй только paid-платежи, при их отсутствии считай 0. Сортируй по номеру заказа.',
        "WITH paid AS (SELECT order_id, SUM(amount) AS paid_amount FROM payments WHERE payment_status = 'paid' GROUP BY order_id) SELECT o.order_id, o.total_amount, COALESCE(p.paid_amount,0) AS paid_amount FROM orders o LEFT JOIN paid p USING (order_id) WHERE o.status = 'delivered' AND o.total_amount <> COALESCE(p.paid_amount,0) ORDER BY o.order_id",
        'Сначала сведи платежи к одной строке на заказ.'),
      task('c4-days', 'Неделя без пропусков', 'Покажи дату и сумму доставленных заказов за каждый день с 9 по 16 января 2026 года включительно, в том числе в дни без доставок. Сортируй по дате.',
        "WITH cal AS (SELECT d::date AS day FROM generate_series(DATE '2026-01-09', DATE '2026-01-16', INTERVAL '1 day') g(d)), daily AS (SELECT created_at AS day, SUM(total_amount) AS revenue FROM orders WHERE status = 'delivered' GROUP BY created_at) SELECT day, COALESCE(revenue,0) AS revenue FROM cal LEFT JOIN daily USING (day) ORDER BY day",
        'Фиксированный календарь удобно соединить с дневными итогами.'),
      task('c4-new', 'Клиенты только одного периода', 'Покажи ID клиентов с доставленными или полностью возвращёнными заказами в декабре 2025, у которых таких заказов не было в ноябре 2025. По возрастанию ID.',
        "WITH recent AS (SELECT customer_id FROM analytics_orders WHERE status IN ('delivered','refunded') AND created_at >= TIMESTAMP '2025-12-01' AND created_at < TIMESTAMP '2026-01-01'), before AS (SELECT customer_id FROM analytics_orders WHERE status IN ('delivered','refunded') AND created_at >= TIMESTAMP '2025-11-01' AND created_at < TIMESTAMP '2025-12-01') SELECT customer_id FROM recent EXCEPT SELECT customer_id FROM before ORDER BY customer_id",
        'Построй два набора клиентов на соседних периодах и найди разность.')
    ]
  },
  {
    id: 'check-5', after: 'windows', title: 'Динамика и приоритеты', time: 60,
    description: 'Соедини исторические продажи, агрегации и окна. Заранее сформулируй, как обрабатывать ничьи.',
    skills: ['CTE', 'JOIN', 'ROW_NUMBER', 'LAG', 'ROWS'],
    tasks: [
      task('c5-tops', 'Два заказа на канал', 'Для продаж марта 2025 года (delivered или refunded) покажи до двух заказов с наибольшей чистой суммой в каждом канале. При равной чистой сумме приоритет у меньшего номера заказа. Выведи канал, номер и чистую сумму, сортируй по каналу и приоритету.',
        "WITH ranked AS (SELECT sales_channel, order_id, total_amount-refund_amount AS net, ROW_NUMBER() OVER (PARTITION BY sales_channel ORDER BY total_amount-refund_amount DESC, order_id) AS rn FROM analytics_orders WHERE status IN ('delivered','refunded') AND created_at >= TIMESTAMP '2025-03-01' AND created_at < TIMESTAMP '2025-04-01') SELECT sales_channel, order_id, net FROM ranked WHERE rn <= 2 ORDER BY sales_channel,rn",
        'Сначала отбери продажи периода, затем применяй окно внутри канала.'),
      task('c5-change', 'Чек за неделю', 'За каждый день с 9 по 16 января 2026 включительно выведи дату, сумму доставленных заказов, её изменение к предыдущему календарному дню. Без доставок показывай 0. В первый день изменение NULL. Сортируй по дате.',
        "WITH cal AS (SELECT d::date AS day FROM generate_series(DATE '2026-01-09', DATE '2026-01-16', INTERVAL '1 day') g(d)), daily AS (SELECT created_at AS day,SUM(total_amount) AS revenue FROM orders WHERE status='delivered' GROUP BY created_at), series AS (SELECT day, COALESCE(revenue,0) AS revenue FROM cal LEFT JOIN daily USING(day)) SELECT day,revenue,revenue-LAG(revenue) OVER(ORDER BY day) AS delta FROM series ORDER BY day",
        'Создай ряд без пробелов прежде, чем брать предыдущее значение.'),
      task('c5-running', 'Накопительная выручка по городу', 'Для доставленных заказов покажи город магазина, дату, дневную сумму и накопительную сумму в городе. Покажи только дни с доставками. Сортировка по городу, затем по дате.',
        "WITH daily AS (SELECT s.city,o.created_at AS day,SUM(o.total_amount) AS revenue FROM orders o JOIN stores s USING(store_id) WHERE o.status='delivered' GROUP BY s.city,o.created_at) SELECT city,day,revenue,SUM(revenue) OVER(PARTITION BY city ORDER BY day ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running FROM daily ORDER BY city,day",
        'Перед окном собери по одной строке на город и день.')
    ]
  },
  {
    id: 'check-6', after: 'analytics', title: 'Экзамен по аналитическому SQL', time: 90,
    description: 'Выполни бизнес-запросы самостоятельно. В итоговой работе используй свои сверки и формулируй ограничения данных.',
    skills: ['Декомпозиция', 'Метрики', 'Воронка', 'Когорты'],
    tasks: [
      task('c6-revenue', 'Динамика чистой выручки', 'По каждому календарному месяцу 2025 года и каналу выведи месяц, канал, чистую выручку и процент изменения к прошлому календарному месяцу, с двумя знаками. Считай продажи по delivered и refunded. Добавь нули для месяцев без продаж. Для января и нулевой базы оставь изменение NULL. Порядок по каналу и месяцу.',
        "WITH cal AS (SELECT m::date AS month FROM generate_series(DATE '2025-01-01', DATE '2025-12-01', INTERVAL '1 month') g(m)), channels AS (SELECT DISTINCT sales_channel FROM analytics_orders), monthly AS (SELECT date_trunc('month',created_at)::date AS month,sales_channel,SUM(total_amount-refund_amount) AS net FROM analytics_orders WHERE status IN ('delivered','refunded') AND created_at>=TIMESTAMP '2025-01-01' AND created_at<TIMESTAMP '2026-01-01' GROUP BY 1,2), full_series AS (SELECT c.month,ch.sales_channel,COALESCE(m.net,0) AS net FROM cal c CROSS JOIN channels ch LEFT JOIN monthly m ON m.month=c.month AND m.sales_channel=ch.sales_channel), compared AS (SELECT *,LAG(net) OVER(PARTITION BY sales_channel ORDER BY month) AS prev FROM full_series) SELECT month,sales_channel,net,ROUND(100.0*(net-prev)/NULLIF(prev,0),2) AS change_pct FROM compared ORDER BY sales_channel,month",
        'Создай матрицу месяц × канал, затем сводку и сравнение внутри канала.'),
      task('c6-funnel', 'Строгая воронка', 'Рассчитай числа сессий на этапах «page_view», «add_to_cart после первого просмотра», «purchase после первой подходящей корзины». Выведи одну строку и три счётчика в порядке этапов. При одинаковом времени следующее событие этапом не считается.',
        "WITH views AS (SELECT session_id,MIN(event_at) AS viewed_at FROM product_events WHERE event_type='page_view' GROUP BY session_id), carts AS (SELECT v.session_id,MIN(e.event_at) AS cart_at FROM views v JOIN product_events e ON e.session_id=v.session_id AND e.event_type='add_to_cart' AND e.event_at>v.viewed_at GROUP BY v.session_id), purchases AS (SELECT c.session_id FROM carts c JOIN product_events e ON e.session_id=c.session_id AND e.event_type='purchase' AND e.event_at>c.cart_at GROUP BY c.session_id) SELECT (SELECT COUNT(*) FROM views) AS starts,(SELECT COUNT(*) FROM carts) AS carts,(SELECT COUNT(*) FROM purchases) AS purchases",
        'Каждый последующий этап зависит от найденного времени предыдущего этапа.'),
      task('c6-retention', 'Возврат через один месяц', 'Для когорт по месяцу первой delivered-покупки размером от трёх клиентов за январь–ноябрь 2023 включительно выведи месяц когорты, её размер, число покупателей в следующем месяце и долю вернувшихся с двумя знаками. Покажи ноль при отсутствии возвратов, сортируй по месяцу.',
        "WITH activity AS (SELECT DISTINCT customer_id,date_trunc('month',created_at)::date AS month FROM analytics_orders WHERE status='delivered'), firsts AS (SELECT customer_id,MIN(month) AS cohort FROM activity GROUP BY customer_id) SELECT f.cohort,COUNT(*) AS cohort_size,COUNT(a.customer_id) AS returning,ROUND(100.0*COUNT(a.customer_id)/COUNT(*),2) AS retention_pct FROM firsts f LEFT JOIN activity a ON a.customer_id=f.customer_id AND a.month=(f.cohort+INTERVAL '1 month')::date WHERE f.cohort>=DATE '2023-01-01' AND f.cohort<DATE '2023-12-01' GROUP BY f.cohort HAVING COUNT(*)>=3 ORDER BY f.cohort",
        'Закрепи одну строку на клиента и месяц активности, затем левым соединением ищи месяц +1.'),
      task('c6-recon', 'Двойная проверка выручки', 'Для состоявшихся продаж (delivered, refunded) за 2025 год выведи месяц, сумму чистой выручки по заказам и сумму по товарным позициям после вычета возвратов. Складывай сумму возврата ровно один раз на заказ. Порядок по месяцу.',
        "WITH item_totals AS (SELECT order_id,SUM(quantity*unit_price) AS items FROM analytics_order_items GROUP BY order_id) SELECT date_trunc('month',o.created_at)::date AS month,SUM(o.total_amount-o.refund_amount) AS order_net,SUM(COALESCE(i.items,0)-o.refund_amount) AS item_net FROM analytics_orders o LEFT JOIN item_totals i USING(order_id) WHERE o.status IN ('delivered','refunded') AND o.created_at>=TIMESTAMP '2025-01-01' AND o.created_at<TIMESTAMP '2026-01-01' GROUP BY 1 ORDER BY 1",
        'Уменьши зерно товарных позиций до уровня заказа до соединения.')
    ]
  }
];

const practice = (lesson, id, ...args) => ({ ...task(id, ...args), lesson });
export const workshopTasks = [
  practice('tables', 'w-items', 'Позиции одного заказа', 'Покажи ID позиции, ID товара и количество для заказа 109, по возрастанию ID позиции.', 'SELECT item_id,product_id,quantity FROM order_items WHERE order_id=109 ORDER BY item_id', 'Выбирай таблицу с одной строкой на позицию.'),
  practice('tables', 'w-stores', 'Справочник филиалов', 'Покажи ID и название всех магазинов по возрастанию ID.', 'SELECT store_id,store_name FROM stores ORDER BY store_id', 'Тебе нужна таблица stores.'),
  practice('select', 'w-fee', 'Стоимость упаковки', 'Покажи номер заказа, исходную сумму и сумму с упаковкой 50 рублей, по возрастанию номера.', 'SELECT order_id,total_amount,total_amount+50 AS with_packaging FROM orders ORDER BY order_id', 'Используй арифметическое выражение в SELECT.'),
  practice('select', 'w-catalog', 'Каталог для команды', 'Покажи название товара, категорию и цену. Сначала по алфавиту категории, затем по алфавиту названия товара.', 'SELECT product_name,category,price FROM products ORDER BY category,product_name', 'Столбцы находятся в products.'),
  practice('unique', 'w-cities', 'Карта клиентской базы', 'Покажи уникальные города клиентов по алфавиту.', 'SELECT DISTINCT city FROM customers ORDER BY city', 'Оставь только одну колонку до DISTINCT.'),
  practice('unique', 'w-status-pairs', 'Операции по клиентам', 'Покажи уникальные пары ID клиента и статус заказа. Сортируй по ID клиента, затем по статусу.', 'SELECT DISTINCT customer_id,status FROM orders ORDER BY customer_id,status', 'DISTINCT действует на пару выбранных значений.'),
  practice('where', 'w-offer', 'Подборка для акции', 'Покажи номер, дату и сумму доставленных заказов магазина 1 или магазина 3 на сумму от 1000 рублей. Сортируй по номеру.', "SELECT order_id,created_at,total_amount FROM orders WHERE store_id IN (1,3) AND status='delivered' AND total_amount>=1000 ORDER BY order_id", 'Объедини два магазина в одно условие.'),
  practice('null', 'w-missing', 'Распределение задач', 'Покажи номер, статус и число 1, если сотрудник не назначен, или 0 в остальных случаях. По номеру заказа.', 'SELECT order_id,status,CASE WHEN employee_id IS NULL THEN 1 ELSE 0 END AS unassigned FROM orders ORDER BY order_id', 'В CASE проверь IS NULL.'),
  practice('sorting', 'w-rush', 'Последние отправления', 'Выведи три самых свежих shipped-заказа, дата и номер по убыванию. Покажи номер и дату.', "SELECT order_id,created_at FROM orders WHERE status='shipped' ORDER BY created_at DESC,order_id DESC LIMIT 3", 'Статус отбирается прежде сортировки и ограничения.'),
  practice('aggregate', 'w-minmax', 'Разброс суммы у филиалов', 'Для каждого магазина с заказами выведи ID, минимальную и максимальную сумму заказа. Сортируй по ID магазина.', 'SELECT store_id, MIN(total_amount) AS min_amount,MAX(total_amount) AS max_amount FROM orders GROUP BY store_id ORDER BY store_id', 'Используй два агрегата по сумме.'),
  practice('having', 'w-active', 'Повторные покупатели', 'Покажи ID клиентов с двумя и более доставленными заказами и число этих заказов. Сначала больше заказов, затем меньший ID.', "SELECT customer_id,COUNT(*) AS purchases FROM orders WHERE status='delivered' GROUP BY customer_id HAVING COUNT(*)>=2 ORDER BY purchases DESC,customer_id", 'Порог применяется к группе после фильтра статуса.'),
  practice('shares', 'w-assign-rate', 'Доля назначенных заказов', 'По магазину выведи ID, общее число и процент заказов с назначенным сотрудником (два знака). Сортируй по ID магазина.', 'SELECT store_id,COUNT(*) AS total,ROUND(100.0*COUNT(employee_id)/COUNT(*),2) AS assigned_pct FROM orders GROUP BY store_id ORDER BY store_id', 'COUNT(employee_id) пропускает NULL.'),
  practice('join', 'w-client-city', 'Куда ушли покупки', 'Выведи номер доставленного заказа, город клиента и название магазина. По номеру заказа.', "SELECT o.order_id,c.city,s.store_name FROM orders o JOIN customers c USING(customer_id) JOIN stores s USING(store_id) WHERE o.status='delivered' ORDER BY o.order_id", 'Город клиента возьми из customers.'),
  practice('left-join', 'w-unused', 'Покрытие каталога', 'Для всех товаров покажи ID, название и суммарное количество единиц в позициях. Если позиций нет — 0. Порядок по ID товара.', 'SELECT p.product_id,p.product_name,COALESCE(SUM(i.quantity),0) AS units FROM products p LEFT JOIN order_items i USING(product_id) GROUP BY p.product_id,p.product_name ORDER BY p.product_id', 'Начни со всех продуктов.'),
  practice('exists', 'w-no-payment', 'Заказы без подтверждения', 'Покажи номер и статус заказов, у которых нет платёжной строки paid. По номеру заказа.', "SELECT o.order_id,o.status FROM orders o WHERE NOT EXISTS (SELECT 1 FROM payments p WHERE p.order_id=o.order_id AND p.payment_status='paid') ORDER BY o.order_id", 'Подзапрос ищет хотя бы одну подходящую оплату.'),
  practice('cte', 'w-ticket-audit', 'Сверка второго источника', 'Покажи номер заказа, его сумму и сумму позиций, когда сумма позиций выше суммы заказа. Отсутствие позиций трактуй как ноль. По номеру заказа.', 'WITH item_totals AS (SELECT order_id,SUM(quantity*unit_price) AS amount FROM order_items GROUP BY order_id) SELECT o.order_id,o.total_amount,COALESCE(i.amount,0) AS item_total FROM orders o LEFT JOIN item_totals i USING(order_id) WHERE COALESCE(i.amount,0)>o.total_amount ORDER BY o.order_id', 'Сначала агрегируй строки из order_items.'),
  practice('sets', 'w-city-overlap', 'Активные города', 'Покажи список общих городов stores и customers по алфавиту.', 'SELECT city FROM stores INTERSECT SELECT city FROM customers ORDER BY city', 'Требуется пересечение множеств.'),
  practice('dates', 'w-revenue-quarter', 'Помесячный отчёт за квартал', 'Покажи начало месяца и чистую выручку состоявшихся продаж (delivered или refunded) за первый квартал 2025. Выведи месяцы, где есть такие продажи, по возрастанию.', "SELECT date_trunc('month',created_at)::date AS month,SUM(total_amount-refund_amount) AS net FROM analytics_orders WHERE status IN ('delivered','refunded') AND created_at>=TIMESTAMP '2025-01-01' AND created_at<TIMESTAMP '2025-04-01' GROUP BY 1 ORDER BY 1", 'Начало апреля — верхняя исключающая граница.'),
  practice('rank', 'w-largest', 'Первые места с ничьими', 'Покажи ID магазина, ID заказа и сумму всех доставленных заказов с максимальной суммой в их магазине. Сортируй по ID магазина и ID заказа.', "WITH ranked AS (SELECT store_id,order_id,total_amount,RANK() OVER(PARTITION BY store_id ORDER BY total_amount DESC) AS place FROM orders WHERE status='delivered') SELECT store_id,order_id,total_amount FROM ranked WHERE place=1 ORDER BY store_id,order_id", 'Сохрани все ничьи. ID заказа используй в финальной сортировке.'),
  practice('lag', 'w-latest-delta', 'Чек к предыдущей доставке', 'Для каждого доставленного заказа выведи ID клиента, ID заказа, сумму и разницу с предыдущим доставленным заказом клиента (NULL у первого). Порядок по ID клиента, дате и ID заказа.', "WITH completed AS (SELECT customer_id,order_id,created_at,total_amount FROM orders WHERE status='delivered') SELECT customer_id,order_id,total_amount,total_amount-LAG(total_amount) OVER(PARTITION BY customer_id ORDER BY created_at,order_id) AS delta FROM completed ORDER BY customer_id,created_at,order_id", 'Окно должно видеть только доставленные заказы.'),
  practice('frames', 'w-day-avg', 'Среднее по двум соседним дням', 'Покажи дату, валовую сумму заказов и среднее этой суммы за текущую и предыдущую строку с двумя знаками. Включай все статусы и только дни с заказами, сортируй по дате.', 'WITH daily AS (SELECT created_at AS day,SUM(total_amount) AS gross FROM orders GROUP BY created_at) SELECT day,gross,ROUND(AVG(gross) OVER(ORDER BY day ROWS BETWEEN 1 PRECEDING AND CURRENT ROW),2) AS avg_2 FROM daily ORDER BY day', 'Сначала дневное зерно, затем явная рамка.'),
  practice('revenue', 'w-net-by-store', 'Нетто-выручка филиалов', 'За 2025 год выведи ID, название магазина, число состоявшихся продаж (delivered или refunded) и чистую выручку по всем магазинам. Без продаж покажи нули, сортируй по ID.', "WITH sales AS (SELECT store_id,COUNT(*) AS volume,SUM(total_amount-refund_amount) AS net FROM analytics_orders WHERE status IN ('delivered','refunded') AND created_at>=TIMESTAMP '2025-01-01' AND created_at<TIMESTAMP '2026-01-01' GROUP BY store_id) SELECT s.store_id,s.store_name,COALESCE(a.volume,0),COALESCE(a.net,0) FROM stores s LEFT JOIN sales a USING(store_id) ORDER BY s.store_id", 'Правильный источник строк — справочник магазинов.'),
  practice('funnel', 'w-cart-rate', 'Конверсия корзины', 'По каждому товару покажи ID, число уникальных сессий с product_view и число таких сессий с add_to_cart. Наличие событий важнее порядка. Оставь товары с просмотром, сортируй по ID.', "WITH stages AS (SELECT product_id,session_id,BOOL_OR(event_type='product_view') AS viewed,BOOL_OR(event_type='add_to_cart') AS cart FROM product_events GROUP BY product_id,session_id) SELECT product_id,COUNT(*) AS views,COUNT(*) FILTER (WHERE cart) AS carts FROM stages WHERE viewed GROUP BY product_id ORDER BY product_id", 'Зерно CTE — товар и сессия.'),
  practice('retention', 'w-first', 'Размер когорт', 'Сгруппируй клиентов с хотя бы одной доставленной покупкой по месяцу первой доставки (используй created_at заказа). Выведи месяц и размер когорты по возрастанию месяца.', "WITH firsts AS (SELECT customer_id,MIN(created_at) AS first_at FROM analytics_orders WHERE status='delivered' GROUP BY customer_id) SELECT date_trunc('month',first_at)::date AS cohort,COUNT(*) AS customers FROM firsts GROUP BY 1 ORDER BY 1", 'Зафиксируй первое событие на клиента до агрегации когорты.'),
  practice('qa', 'w-refunds', 'Проверка правил возврата', 'Покажи одну строку: число негативных возвратов, число возвратов выше полной суммы и число полных возвратов со статусом refunded, где сумма возврата не равна полной сумме. Используй analytics_orders.', "SELECT COUNT(*) FILTER (WHERE refund_amount<0),COUNT(*) FILTER (WHERE refund_amount>total_amount),COUNT(*) FILTER (WHERE status='refunded' AND refund_amount<>total_amount) FROM analytics_orders", 'Нужны три условных счётчика, даже если на текущей базе все равны нулю.')
];
