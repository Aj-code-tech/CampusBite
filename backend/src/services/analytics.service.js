
import pool from "../config/db.js";

// Only successfully captured payments count as paid orders.
const PAID_ORDER_CONDITION = `
    EXISTS (
        SELECT 1
        FROM payments p
        WHERE p.order_id = o.id
          AND p.status = 'CAPTURED'
    )
`;


// 1. Natural-language analytics queries
export const queryAnalytics = async (question) => {
    if (typeof question !== "string" || !question.trim()) {
        throw new Error("Please provide an analytics question");
    }

    const q = question.toLowerCase().trim();

    // Orders today
    if (
        q.includes("orders today") ||
        q.includes("how many orders today")
    ) {
        const result = await pool.query(`
            SELECT COUNT(*)::int AS total_orders
            FROM orders o
            WHERE ${PAID_ORDER_CONDITION}
              AND (o.created_at AT TIME ZONE 'Asia/Kolkata')::date =
                  (NOW() AT TIME ZONE 'Asia/Kolkata')::date
        `);

        return {
            intent: "ORDERS_TODAY",
            question,
            explanation: `There were ${result.rows[0].total_orders} successfully paid orders today.`,
            data: result.rows
        };
    }

    // Revenue yesterday
    if (
        q.includes("revenue yesterday") ||
        (q.includes("how much revenue") && q.includes("yesterday"))
    ) {
        const result = await pool.query(`
            SELECT
                COALESCE(SUM(p.amount), 0)::numeric(12,2)
                    AS total_revenue
            FROM payments p
            JOIN orders o ON o.id = p.order_id
            WHERE p.status = 'CAPTURED'
              AND (o.created_at AT TIME ZONE 'Asia/Kolkata')::date =
                  (NOW() AT TIME ZONE 'Asia/Kolkata')::date - 1
        `);

        return {
            intent: "REVENUE_YESTERDAY",
            question,
            explanation: `Revenue generated yesterday was ₹${Number(result.rows[0].total_revenue).toFixed(2)}.`,
            data: result.rows
        };
    }

    // Best-selling category
    if (
        q.includes("category") ||
        q.includes("categories")
    ) {
        const result = await pool.query(`
            SELECT
                m.category,
                SUM(oi.quantity)::int AS units_sold,
                SUM(oi.quantity * oi.unit_price)::numeric(12,2)
                    AS revenue
            FROM order_items oi
            JOIN orders o ON o.id = oi.order_id
            JOIN menu_items m ON m.id = oi.menu_item_id
            WHERE ${PAID_ORDER_CONDITION}
              AND (o.created_at AT TIME ZONE 'Asia/Kolkata') >=
                  date_trunc(
                      'week',
                      NOW() AT TIME ZONE 'Asia/Kolkata'
                  )
            GROUP BY m.category
            ORDER BY units_sold DESC
            LIMIT 5
        `);

        return {
            intent: "TOP_SELLING_CATEGORIES",
            question,
            period: "THIS_WEEK",
            explanation: "Category-wise sales for this week.",
            data: result.rows
        };
    }

    // Top five selling items this week
    if (
        q.includes("top") ||
        q.includes("selling items") ||
        q.includes("best selling")
    ) {
        const result = await pool.query(`
            SELECT
                m.id AS item_id,
                m.name AS item_name,
                COALESCE(SUM(oi.quantity), 0)::int AS units_sold,
                COALESCE(
                    SUM(oi.quantity * oi.unit_price), 0
                )::numeric(12,2) AS revenue
            FROM order_items oi
            JOIN orders o ON o.id = oi.order_id
            JOIN menu_items m ON m.id = oi.menu_item_id
            WHERE ${PAID_ORDER_CONDITION}
              AND (o.created_at AT TIME ZONE 'Asia/Kolkata') >=
                  date_trunc(
                      'week',
                      NOW() AT TIME ZONE 'Asia/Kolkata'
                  )
            GROUP BY m.id, m.name
            ORDER BY units_sold DESC
            LIMIT 5
        `);

        return {
            intent: "TOP_SELLING_ITEMS",
            question,
            period: "THIS_WEEK",
            explanation: "Here are the five best-selling menu items this week.",
            data: result.rows
        };
    }

    throw new Error(
        "Unsupported analytics question. Try asking about orders today, revenue yesterday, top 5 selling items this week, or best-selling category."
    );
};


// 2. Sales trends: Today, This Week and This Month
export const queryTrends = async (period = "THIS_WEEK") => {
    const validPeriods = [
        "TODAY",
        "THIS_WEEK",
        "THIS_MONTH"
    ];

    if (!validPeriods.includes(period)) {
        throw new Error("Invalid trend period");
    }

    // Calculate current and previous comparison windows.
    const boundsCTE = `
        WITH clock AS (
            SELECT NOW() AT TIME ZONE 'Asia/Kolkata' AS local_now
        ),
        bounds AS (
            SELECT
                CASE
                    WHEN $1 = 'TODAY'
                        THEN date_trunc('day', local_now)
                    WHEN $1 = 'THIS_WEEK'
                        THEN date_trunc('week', local_now)
                    ELSE date_trunc('month', local_now)
                END AS current_start,
                local_now AS current_end
            FROM clock
        ),
        periods AS (
            SELECT
                current_start,
                current_end,

                CASE
                    WHEN $1 = 'TODAY'
                        THEN current_start - INTERVAL '1 day'
                    WHEN $1 = 'THIS_WEEK'
                        THEN current_start - INTERVAL '1 week'
                    ELSE current_start - INTERVAL '1 month'
                END AS previous_start,

                CASE
                    WHEN $1 = 'TODAY'
                        THEN current_start - INTERVAL '1 day'
                             + (current_end - current_start)
                    WHEN $1 = 'THIS_WEEK'
                        THEN current_start - INTERVAL '1 week'
                             + (current_end - current_start)
                    ELSE current_start - INTERVAL '1 month'
                         + (current_end - current_start)
                END AS previous_end
            FROM bounds
        )
    `;

    // Current and previous period summary
    const summaryResult = await pool.query(`
        ${boundsCTE}

        SELECT
            COALESCE((
                SELECT SUM(oi.quantity)
                FROM order_items oi
                JOIN orders o ON o.id = oi.order_id
                CROSS JOIN periods b
                WHERE ${PAID_ORDER_CONDITION}
                  AND (o.created_at AT TIME ZONE 'Asia/Kolkata')
                      >= b.current_start
                  AND (o.created_at AT TIME ZONE 'Asia/Kolkata')
                      < b.current_end
            ), 0)::int AS total_current_units,

            COALESCE((
                SELECT SUM(oi.quantity)
                FROM order_items oi
                JOIN orders o ON o.id = oi.order_id
                CROSS JOIN periods b
                WHERE ${PAID_ORDER_CONDITION}
                  AND (o.created_at AT TIME ZONE 'Asia/Kolkata')
                      >= b.previous_start
                  AND (o.created_at AT TIME ZONE 'Asia/Kolkata')
                      < b.previous_end
            ), 0)::int AS total_previous_units,

            COALESCE((
                SELECT SUM(p.amount)
                FROM payments p
                JOIN orders o ON o.id = p.order_id
                CROSS JOIN periods b
                WHERE p.status = 'CAPTURED'
                  AND (o.created_at AT TIME ZONE 'Asia/Kolkata')
                      >= b.current_start
                  AND (o.created_at AT TIME ZONE 'Asia/Kolkata')
                      < b.current_end
            ), 0)::numeric(12,2) AS total_current_revenue,

            COALESCE((
                SELECT SUM(p.amount)
                FROM payments p
                JOIN orders o ON o.id = p.order_id
                CROSS JOIN periods b
                WHERE p.status = 'CAPTURED'
                  AND (o.created_at AT TIME ZONE 'Asia/Kolkata')
                      >= b.previous_start
                  AND (o.created_at AT TIME ZONE 'Asia/Kolkata')
                      < b.previous_end
            ), 0)::numeric(12,2) AS total_previous_revenue
    `, [period]);

    const summary = summaryResult.rows[0];

    const currentUnits = Number(summary.total_current_units);
    const previousUnits = Number(summary.total_previous_units);

    // Growth is undefined when previous sales are zero.
    const growthPercent = previousUnits === 0
        ? null
        : ((currentUnits - previousUnits) / previousUnits) * 100;

    const overallTrend =
        previousUnits === 0 && currentUnits > 0
            ? "NEW"
            : growthPercent > 0
                ? "INCREASING"
                : growthPercent < 0
                    ? "DECREASING"
                    : "STABLE";


    // Item-wise sales comparison
    const insightsResult = await pool.query(`
        ${boundsCTE}

        SELECT
            m.id AS item_id,
            m.name AS item_name,

            COALESCE(SUM(oi.quantity) FILTER (
                WHERE (o.created_at AT TIME ZONE 'Asia/Kolkata')
                    >= b.current_start
                  AND (o.created_at AT TIME ZONE 'Asia/Kolkata')
                    < b.current_end
            ), 0)::int AS current_units,

            COALESCE(SUM(oi.quantity) FILTER (
                WHERE (o.created_at AT TIME ZONE 'Asia/Kolkata')
                    >= b.previous_start
                  AND (o.created_at AT TIME ZONE 'Asia/Kolkata')
                    < b.previous_end
            ), 0)::int AS previous_units

        FROM menu_items m
        CROSS JOIN periods b

        LEFT JOIN order_items oi
            ON oi.menu_item_id = m.id

        LEFT JOIN orders o
            ON o.id = oi.order_id
            AND ${PAID_ORDER_CONDITION}

        GROUP BY m.id, m.name

        HAVING
            COALESCE(SUM(oi.quantity) FILTER (
                WHERE (o.created_at AT TIME ZONE 'Asia/Kolkata')
                    >= b.current_start
                  AND (o.created_at AT TIME ZONE 'Asia/Kolkata')
                    < b.current_end
            ), 0) > 0

            OR

            COALESCE(SUM(oi.quantity) FILTER (
                WHERE (o.created_at AT TIME ZONE 'Asia/Kolkata')
                    >= b.previous_start
                  AND (o.created_at AT TIME ZONE 'Asia/Kolkata')
                    < b.previous_end
            ), 0) > 0

        ORDER BY current_units DESC
    `, [period]);


    // Calculate growth for each menu item.
    const insights = insightsResult.rows.map((item) => {
        const current = Number(item.current_units);
        const previous = Number(item.previous_units);

        const growth = previous === 0
            ? null
            : ((current - previous) / previous) * 100;

        const trend =
            previous === 0 && current > 0
                ? "NEW"
                : growth > 0
                    ? "INCREASING"
                    : growth < 0
                        ? "DECREASING"
                        : "STABLE";

        return {
            ...item,

            growth_percent: growth === null
                ? null
                : Number(growth.toFixed(2)),

            trend
        };
    });


    // Final response
    return {
        period,

        summary: {
            total_current_units: currentUnits,
            total_previous_units: previousUnits,

            total_current_revenue: Number(
                summary.total_current_revenue
            ),

            total_previous_revenue: Number(
                summary.total_previous_revenue
            ),

            overall_growth_percent: growthPercent === null
                ? null
                : Number(growthPercent.toFixed(2)),

            overall_trend: overallTrend
        },

        insights
    };
};


// 3. Dashboard chart data
export const getDashboardCharts = async (period = "THIS_WEEK") => {
    const validPeriods = ["TODAY", "THIS_WEEK", "THIS_MONTH"];

    if (!validPeriods.includes(period)) {
        throw new Error("Invalid dashboard period");
    }

    const periodCTE = `
        WITH clock AS (
            SELECT NOW() AT TIME ZONE 'Asia/Kolkata' AS local_now
        ),
        bounds AS (
            SELECT
                CASE
                    WHEN $1 = 'TODAY'
                        THEN date_trunc('day', local_now)
                    WHEN $1 = 'THIS_WEEK'
                        THEN date_trunc('week', local_now)
                    ELSE date_trunc('month', local_now)
                END AS period_start,
                local_now AS period_end
            FROM clock
        )
    `;

    // Revenue grouped by day
    const revenueResult = await pool.query(`
        ${periodCTE},
        days AS (
            SELECT generate_series(
                date_trunc('day', period_start),
                date_trunc('day', period_end),
                INTERVAL '1 day'
            ) AS sale_day
            FROM bounds
        )
        SELECT
            to_char(d.sale_day, 'DD Mon') AS day,
            COALESCE(SUM(p.amount), 0)::numeric(12,2) AS revenue
        FROM days d
        LEFT JOIN orders o
            ON (o.created_at AT TIME ZONE 'Asia/Kolkata') >= d.sale_day
            AND (o.created_at AT TIME ZONE 'Asia/Kolkata')
                < d.sale_day + INTERVAL '1 day'
        LEFT JOIN payments p
            ON p.order_id = o.id
            AND p.status = 'CAPTURED'
        GROUP BY d.sale_day
        ORDER BY d.sale_day
    `, [period]);

    // Top five selling items
    const itemsResult = await pool.query(`
        ${periodCTE}
        SELECT
            m.name AS item_name,
            SUM(oi.quantity)::int AS units_sold,
            SUM(oi.quantity * oi.unit_price)::numeric(12,2)
                AS revenue
        FROM order_items oi
        JOIN orders o ON o.id = oi.order_id
        JOIN payments p
            ON p.order_id = o.id
            AND p.status = 'CAPTURED'
        JOIN menu_items m ON m.id = oi.menu_item_id
        CROSS JOIN bounds b
        WHERE (o.created_at AT TIME ZONE 'Asia/Kolkata')
            >= b.period_start
          AND (o.created_at AT TIME ZONE 'Asia/Kolkata')
            < b.period_end
        GROUP BY m.id, m.name
        ORDER BY units_sold DESC
        LIMIT 5
    `, [period]);

    // Category-wise revenue
    const categoriesResult = await pool.query(`
        ${periodCTE}
        SELECT
            m.category,
            SUM(oi.quantity)::int AS units_sold,
            SUM(oi.quantity * oi.unit_price)::numeric(12,2)
                AS revenue
        FROM order_items oi
        JOIN orders o ON o.id = oi.order_id
        JOIN payments p
            ON p.order_id = o.id
            AND p.status = 'CAPTURED'
        JOIN menu_items m ON m.id = oi.menu_item_id
        CROSS JOIN bounds b
        WHERE (o.created_at AT TIME ZONE 'Asia/Kolkata')
            >= b.period_start
          AND (o.created_at AT TIME ZONE 'Asia/Kolkata')
            < b.period_end
        GROUP BY m.category
        ORDER BY revenue DESC
    `, [period]);

    return {
        period,
        revenueTrend: revenueResult.rows.map(row => ({
            day: row.day,
            revenue: Number(row.revenue)
        })),
        topSellingItems: itemsResult.rows.map(row => ({
            ...row,
            units_sold: Number(row.units_sold),
            revenue: Number(row.revenue)
        })),
        categorySales: categoriesResult.rows.map(row => ({
            ...row,
            units_sold: Number(row.units_sold),
            revenue: Number(row.revenue)
        }))
    };
};
