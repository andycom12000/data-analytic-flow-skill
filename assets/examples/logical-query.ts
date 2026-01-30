/**
 * LogicalQuery Examples
 *
 * 展示 LogicalQuery 的結構和使用範例
 * LogicalQuery 是 Semantic (DimensionSpec + AggregationSpec) 和 Physical (SQL) 之間的中間表示
 */

import { LogicalQuery, FilterCondition, OrderByClause, MetricContract } from '../domain/models';

// ============================================================================
// Example 1: 簡單查詢 - 按渠道分組的收入
// ============================================================================

export const simpleQuery: LogicalQuery = {
  // SELECT clause: 要計算的 metrics
  select: [
    {
      name: 'total_revenue',
      type: 'currency',
      aggregation: 'sum',
      semanticField: 'transaction_amount',
      format: { decimals: 2, currency: 'USD' }
    }
  ],

  // GROUP BY clause: 語意化 dimension names
  groupBy: ['channel'],

  // WHERE clause: 過濾條件
  where: [
    { field: 'date', operator: '>=', value: '2024-01-01' },
    { field: 'date', operator: '<=', value: '2024-01-31' }
  ],

  // ORDER BY clause
  orderBy: [
    { field: 'total_revenue', direction: 'DESC' }
  ]
};

// DBDialect 會將此轉為:
/*
SELECT
  user_channels.channel_name AS channel,
  SUM(orders.transaction_amount) AS total_revenue
FROM orders
LEFT JOIN user_channels ON orders.user_id = user_channels.user_id
WHERE DATE(orders.created_at) >= '2024-01-01'
  AND DATE(orders.created_at) <= '2024-01-31'
GROUP BY user_channels.channel_name
ORDER BY total_revenue DESC
*/

// ============================================================================
// Example 2: 多維度查詢 - 按渠道和日期分組
// ============================================================================

export const multiDimensionQuery: LogicalQuery = {
  select: [
    {
      name: 'total_revenue',
      type: 'currency',
      aggregation: 'sum',
      semanticField: 'transaction_amount',
      format: { decimals: 2, currency: 'USD' }
    },
    {
      name: 'order_count',
      type: 'number',
      aggregation: 'count',
      semanticField: 'order_id'
    }
  ],

  // ✅ GOOD: 使用語意化 names + timeGrain
  groupBy: ['channel', 'date:day'],  // 'date:day' 表示按日分組

  where: [
    { field: 'date', operator: '>=', value: '2024-01-01' },
    { field: 'date', operator: '<=', value: '2024-03-31' }
  ],

  orderBy: [
    { field: 'date', direction: 'ASC' },
    { field: 'total_revenue', direction: 'DESC' }
  ]
};

// DBDialect 會處理 'date:day':
/*
SELECT
  user_channels.channel_name AS channel,
  DATE(orders.created_at) AS date,
  SUM(orders.transaction_amount) AS total_revenue,
  COUNT(DISTINCT orders.id) AS order_count
FROM orders
LEFT JOIN user_channels ON orders.user_id = user_channels.user_id
WHERE DATE(orders.created_at) >= '2024-01-01'
  AND DATE(orders.created_at) <= '2024-03-31'
GROUP BY user_channels.channel_name, DATE(orders.created_at)
ORDER BY date ASC, total_revenue DESC
*/

// ============================================================================
// Example 3: 帶複雜 Filters 的查詢
// ============================================================================

export const filteredQuery: LogicalQuery = {
  select: [
    {
      name: 'total_revenue',
      type: 'currency',
      aggregation: 'sum',
      semanticField: 'transaction_amount',
      format: { decimals: 2, currency: 'USD' }
    }
  ],

  groupBy: ['channel', 'region'],

  // ✅ GOOD: 多種 filter operators
  where: [
    // Date range
    { field: 'date', operator: '>=', value: '2024-01-01' },
    { field: 'date', operator: '<=', value: '2024-01-31' },

    // IN clause
    { field: 'channel', operator: 'IN', value: ['organic', 'paid', 'referral'] },

    // Comparison
    { field: 'transaction_amount', operator: '>', value: 50 },

    // LIKE clause
    { field: 'product_name', operator: 'LIKE', value: '%Electronics%' }
  ],

  orderBy: [
    { field: 'total_revenue', direction: 'DESC' }
  ]
};

// ============================================================================
// Example 4: 不同 Time Grains 的查詢
// ============================================================================

// 按小時分組
export const hourlyQuery: LogicalQuery = {
  select: [
    { name: 'total_revenue', type: 'currency', aggregation: 'sum', semanticField: 'transaction_amount', format: { decimals: 2, currency: 'USD' } }
  ],
  groupBy: ['date:hour'],  // ✅ TimeGrain: hour
  where: [
    { field: 'date', operator: '>=', value: '2024-01-01T00:00:00' },
    { field: 'date', operator: '<=', value: '2024-01-01T23:59:59' }
  ]
};
// SQL: DATE_FORMAT(orders.created_at, '%Y-%m-%d %H:00:00')

// 按周分組
export const weeklyQuery: LogicalQuery = {
  select: [
    { name: 'total_revenue', type: 'currency', aggregation: 'sum', semanticField: 'transaction_amount', format: { decimals: 2, currency: 'USD' } }
  ],
  groupBy: ['date:week'],  // ✅ TimeGrain: week
  where: [
    { field: 'date', operator: '>=', value: '2024-01-01' },
    { field: 'date', operator: '<=', value: '2024-12-31' }
  ]
};
// SQL: DATE_FORMAT(orders.created_at, '%Y-%u')

// 按月分組
export const monthlyQuery: LogicalQuery = {
  select: [
    { name: 'total_revenue', type: 'currency', aggregation: 'sum', semanticField: 'transaction_amount', format: { decimals: 2, currency: 'USD' } }
  ],
  groupBy: ['date:month'],  // ✅ TimeGrain: month
  where: [
    { field: 'date', operator: '>=', value: '2023-01-01' },
    { field: 'date', operator: '<=', value: '2024-12-31' }
  ]
};
// SQL: DATE_FORMAT(orders.created_at, '%Y-%m')

// 按季度分組
export const quarterlyQuery: LogicalQuery = {
  select: [
    { name: 'total_revenue', type: 'currency', aggregation: 'sum', semanticField: 'transaction_amount', format: { decimals: 2, currency: 'USD' } }
  ],
  groupBy: ['date:quarter'],  // ✅ TimeGrain: quarter
  where: [
    { field: 'date', operator: '>=', value: '2020-01-01' },
    { field: 'date', operator: '<=', value: '2024-12-31' }
  ]
};
// SQL: CONCAT(YEAR(orders.created_at), '-Q', QUARTER(orders.created_at))

// ============================================================================
// Example 5: 多 Metrics 查詢
// ============================================================================

export const multiMetricQuery: LogicalQuery = {
  select: [
    {
      name: 'total_revenue',
      type: 'currency',
      aggregation: 'sum',
      semanticField: 'transaction_amount',
      format: { decimals: 2, currency: 'USD' }
    },
    {
      name: 'total_cost',
      type: 'currency',
      aggregation: 'sum',
      semanticField: 'product_cost',
      format: { decimals: 2, currency: 'USD' }
    },
    {
      name: 'order_count',
      type: 'number',
      aggregation: 'count',
      semanticField: 'order_id'
    },
    {
      name: 'avg_order_value',
      type: 'currency',
      aggregation: 'avg',
      semanticField: 'transaction_amount',
      format: { decimals: 2, currency: 'USD' }
    },
    {
      name: 'unique_customers',
      type: 'number',
      aggregation: 'count',
      semanticField: 'customer_id'
    }
  ],

  groupBy: ['channel'],

  where: [
    { field: 'date', operator: '>=', value: '2024-01-01' },
    { field: 'date', operator: '<=', value: '2024-01-31' }
  ]
};

// SQL:
/*
SELECT
  user_channels.channel_name AS channel,
  SUM(orders.transaction_amount) AS total_revenue,
  SUM(products.cost * orders.quantity) AS total_cost,
  COUNT(DISTINCT orders.id) AS order_count,
  AVG(orders.transaction_amount) AS avg_order_value,
  COUNT(DISTINCT orders.customer_id) AS unique_customers
FROM orders
LEFT JOIN user_channels ON orders.user_id = user_channels.user_id
LEFT JOIN products ON orders.product_id = products.id
WHERE DATE(orders.created_at) >= '2024-01-01'
  AND DATE(orders.created_at) <= '2024-01-31'
GROUP BY user_channels.channel_name
*/

// ============================================================================
// Example 6: 帶 Pagination 的查詢
// ============================================================================

export const paginatedQuery: LogicalQuery = {
  select: [
    {
      name: 'total_revenue',
      type: 'currency',
      aggregation: 'sum',
      semanticField: 'transaction_amount',
      format: { decimals: 2, currency: 'USD' }
    }
  ],

  groupBy: ['channel'],

  where: [
    { field: 'date', operator: '>=', value: '2024-01-01' },
    { field: 'date', operator: '<=', value: '2024-01-31' }
  ],

  orderBy: [
    { field: 'total_revenue', direction: 'DESC' }
  ],

  // ✅ GOOD: Pagination
  limit: 10,
  offset: 0
};

// SQL:
/*
... (same as above)
ORDER BY total_revenue DESC
LIMIT 10 OFFSET 0
*/

// ============================================================================
// Example 7: 從 DimensionSpec + AggregationSpec 建立 LogicalQuery
// ============================================================================

import { DimensionSpec, AggregationSpec } from '../domain/models';

export function buildLogicalQuery(
  dimensionSpec: DimensionSpec,
  aggregationSpec: AggregationSpec
): LogicalQuery {
  // Build WHERE conditions
  const where: FilterCondition[] = [];

  // Add date range filters
  if (dimensionSpec.dateRange) {
    where.push({
      field: 'date',
      operator: '>=',
      value: dimensionSpec.dateRange.start.toISOString().split('T')[0]
    });
    where.push({
      field: 'date',
      operator: '<=',
      value: dimensionSpec.dateRange.end.toISOString().split('T')[0]
    });
  }

  // Add custom filters
  if (dimensionSpec.filters) {
    for (const [field, value] of Object.entries(dimensionSpec.filters)) {
      if (Array.isArray(value)) {
        where.push({ field, operator: 'IN', value });
      } else {
        where.push({ field, operator: '=', value });
      }
    }
  }

  // Build GROUP BY with time grain
  const groupBy = dimensionSpec.dimensions.map(dim => {
    if (dim === 'date' && dimensionSpec.timeGrain) {
      return `${dim}:${dimensionSpec.timeGrain}`;
    }
    return dim;
  });

  // Build LogicalQuery
  return {
    select: aggregationSpec.metrics.filter(m => m.aggregation !== 'computed'),
    groupBy,
    where: where.length > 0 ? where : undefined,
    orderBy: dimensionSpec.orderBy,
    limit: dimensionSpec.limit,
    offset: dimensionSpec.offset
  };
}

// Usage:
const dimensionSpec: DimensionSpec = {
  dimensions: ['channel', 'date'],
  timeGrain: 'day',
  dateRange: {
    start: new Date('2024-01-01'),
    end: new Date('2024-01-31')
  },
  filters: {
    channel: ['organic', 'paid']
  }
};

const aggregationSpec: AggregationSpec = {
  name: 'revenue-analysis',
  metrics: [
    { name: 'total_revenue', type: 'currency', aggregation: 'sum', semanticField: 'transaction_amount', format: { decimals: 2, currency: 'USD' } },
    { name: 'order_count', type: 'number', aggregation: 'count', semanticField: 'order_id' }
  ],
  compute: (rows) => { /* ... */ }
};

const logicalQuery = buildLogicalQuery(dimensionSpec, aggregationSpec);

// ============================================================================
// Example 8: Computed Metrics 不在 LogicalQuery
// ============================================================================

// ✅ GOOD: Computed metrics 在 AggregationSpec.compute,不在 LogicalQuery
const aggregationWithComputed: AggregationSpec = {
  name: 'conversion-analysis',
  metrics: [
    { name: 'visitors', type: 'number', aggregation: 'count', semanticField: 'visitor_id' },
    { name: 'conversions', type: 'number', aggregation: 'count', semanticField: 'conversion_id' },
    // ✅ Computed metric
    { name: 'conversion_rate', type: 'percentage', aggregation: 'computed', semanticField: null, format: { decimals: 2 } }
  ],
  compute: (rows) => {
    // conversion_rate 在這裡計算
    return rows.map(row => ({
      ...row,
      conversion_rate: row.visitors > 0 ? (row.conversions / row.visitors) * 100 : 0
    }));
  }
};

// LogicalQuery 只包含 non-computed metrics
const queryWithComputed: LogicalQuery = {
  select: [
    { name: 'visitors', type: 'number', aggregation: 'count', semanticField: 'visitor_id' },
    { name: 'conversions', type: 'number', aggregation: 'count', semanticField: 'conversion_id' }
    // ❌ conversion_rate 不在這裡
  ],
  groupBy: ['channel']
};

// ============================================================================
// Type Definitions (參考)
// ============================================================================

interface LogicalQuery {
  select: MetricContract[];
  groupBy: string[];
  where?: FilterCondition[];
  orderBy?: OrderByClause[];
  limit?: number;
  offset?: number;
}

interface FilterCondition {
  field: string;
  operator: '=' | '!=' | '>' | '<' | '>=' | '<=' | 'IN' | 'LIKE';
  value: any;
}

interface OrderByClause {
  field: string;
  direction: 'ASC' | 'DESC';
}

// ============================================================================
// Best Practices
// ============================================================================

/*
✅ DO:
1. groupBy 使用語意化 dimension names
2. 使用 'dimension:timeGrain' 格式表達時間粒度
3. where 條件使用 semantic field names
4. select 只包含 non-computed metrics
5. 保持 LogicalQuery 與 SQL 解耦

❌ DON'T:
1. 不要在 groupBy 包含 SQL expressions
2. 不要在 select 包含 SQL aggregate strings
3. 不要在 where 寫 SQL WHERE clause
4. 不要在 LogicalQuery 包含 computed metrics
5. 不要直接在 LogicalQuery 寫 DB column names

Rationale:
- LogicalQuery 是中間表示,連接 semantic 和 physical
- 它應該是 DB-agnostic,可以轉換為不同 SQL dialects
- Computed metrics 由 AggregationSpec.compute 處理
- DBDialect 負責 LogicalQuery → SQL 的轉換
- 這樣架構可以輕鬆支援不同的 data sources
*/
