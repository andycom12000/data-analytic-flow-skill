# Domain Models 詳解

這份文件詳細說明數據分析後端的核心 Domain Models。

---

## DimensionSpec

### 定義

DimensionSpec 定義如何對數據進行分組和切片，使用**語意化的名稱**，不包含任何 DB schema 資訊。

```typescript
interface DimensionSpec {
  // 要分組的維度 (語意化名稱)
  dimensions: string[];

  // 時間粒度 (如果包含時間維度)
  timeGrain?: 'hour' | 'day' | 'week' | 'month' | 'quarter' | 'year';

  // 日期範圍過濾
  dateRange?: {
    start: Date;
    end: Date;
  };

  // 其他過濾條件 (語意化)
  filters?: Record<string, any>;
}
```

### 使用範例

**範例 1: 按渠道分組**
```typescript
const spec: DimensionSpec = {
  dimensions: ['channel'],
  dateRange: {
    start: new Date('2024-01-01'),
    end: new Date('2024-01-31')
  }
};

// QueryBuilder 會將 'channel' 映射到實際 DB 欄位
// 例如: user_channels.channel_name
```

**範例 2: 按日期和地區分組**
```typescript
const spec: DimensionSpec = {
  dimensions: ['date', 'region'],
  timeGrain: 'day',
  dateRange: {
    start: new Date('2024-01-01'),
    end: new Date('2024-03-31')
  }
};

// QueryBuilder 會處理:
// - 'date' → DATE(orders.created_at)
// - 'region' → users.region
// - timeGrain: 'day' → GROUP BY DATE(...)
```

**範例 3: 多維度分析**
```typescript
const spec: DimensionSpec = {
  dimensions: ['channel', 'product_category', 'date'],
  timeGrain: 'week',
  filters: {
    channel: ['organic', 'paid'],  // Semantic filter
    minOrderValue: 100
  }
};
```

### 設計原則

**✅ 好的 DimensionSpec**
- 使用領域術語 (`'channel'`, `'product_category'`)
- 不知道 DB table 或 column names
- 可以跨不同 data sources 使用
- 清楚表達 business intent

**❌ 壞的 DimensionSpec**
```typescript
// ❌ BAD: 包含 DB schema
const badSpec = {
  dimensions: ['user_channels.channel_name', 'DATE(orders.created_at)'],
  joins: ['LEFT JOIN user_channels ON ...']  // NO!
};
```

### 擴展性

新增 dimension 時:
1. 在 `SupportedDimension` type 新增名稱
2. 在 QueryBuilder 新增 mapping
3. 更新 DB Dialect (如需要)
4. **不修改** DimensionSpec interface

```typescript
// Step 1: 新增 type
type SupportedDimension =
  | 'channel'
  | 'date'
  | 'region'
  | 'product_category'  // New
  | 'customer_segment'; // New

// Step 2: 在 QueryBuilder 新增 mapping
class QueryBuilder {
  private dimensionMapping = {
    'channel': 'user_channels.channel_name',
    'date': 'DATE(orders.created_at)',
    'region': 'users.region',
    'product_category': 'products.category',        // New mapping
    'customer_segment': 'customer_segments.segment' // New mapping
  };
}
```

---

## AggregationSpec

### 定義

AggregationSpec 定義要計算的 metrics 和計算邏輯。它是 **pure function**，不依賴任何 DB 或 Infrastructure。

```typescript
interface AggregationSpec {
  // Aggregation 唯一名稱
  name: string;

  // 需要計算的 metrics
  metrics: MetricContract[];

  // 計算邏輯 (pure function)
  compute: (rows: any[]) => AggregatedData;

  // 可選: 描述
  description?: string;
}
```

### 使用範例

**範例 1: 收入聚合**
```typescript
const revenueAggregation: AggregationSpec = {
  name: 'revenue-analysis',
  description: 'Calculate total revenue, average order value, and transaction count',

  metrics: [
    {
      name: 'total_revenue',
      type: 'currency',
      aggregation: 'sum',
      semanticField: 'transaction_amount'
    },
    {
      name: 'avg_order_value',
      type: 'currency',
      aggregation: 'avg',
      semanticField: 'transaction_amount'
    },
    {
      name: 'transaction_count',
      type: 'number',
      aggregation: 'count',
      semanticField: 'transaction_id'
    }
  ],

  compute: (rows) => {
    // Pure function: 輸入 raw rows, 輸出 aggregated metrics
    const grouped = groupBy(rows, row => row.groupKey);

    return Array.from(grouped.entries()).map(([key, rowsInGroup]) => ({
      dimension: key,
      metrics: {
        total_revenue: sum(rowsInGroup, 'amount'),
        avg_order_value: avg(rowsInGroup, 'amount'),
        transaction_count: rowsInGroup.length
      }
    }));
  }
};
```

**範例 2: 轉換率聚合**
```typescript
const conversionAggregation: AggregationSpec = {
  name: 'conversion-analysis',

  metrics: [
    {
      name: 'total_visitors',
      type: 'number',
      aggregation: 'count',
      semanticField: 'visitor_id'
    },
    {
      name: 'total_conversions',
      type: 'number',
      aggregation: 'count',
      semanticField: 'conversion_id'
    },
    {
      name: 'conversion_rate',
      type: 'percentage',
      aggregation: 'computed',  // Derived metric
      semanticField: null
    }
  ],

  compute: (rows) => {
    const grouped = groupBy(rows, row => row.groupKey);

    return Array.from(grouped.entries()).map(([key, rowsInGroup]) => {
      const visitors = countUnique(rowsInGroup, 'visitor_id');
      const conversions = countUnique(rowsInGroup, 'conversion_id');

      return {
        dimension: key,
        metrics: {
          total_visitors: visitors,
          total_conversions: conversions,
          conversion_rate: visitors > 0 ? (conversions / visitors) * 100 : 0
        }
      };
    });
  }
};
```

### 設計原則

**✅ 好的 AggregationSpec**
- compute 是 pure function (no side effects)
- 不包含 SQL strings
- 不依賴特定 DB structure
- 可以用 mock data 單獨測試
- Metrics 語意清楚

**❌ 壞的 AggregationSpec**
```typescript
// ❌ BAD: 包含 SQL
const badAggregation: AggregationSpec = {
  name: 'bad-example',
  compute: async (rows) => {
    // ❌ 不該在這裡執行 SQL!
    const result = await db.query(`
      SELECT channel, SUM(amount)
      FROM orders
      GROUP BY channel
    `);
    return result;
  }
};

// ❌ BAD: 依賴 DB client
const badAggregation2: AggregationSpec = {
  compute: (rows, dbClient) => {  // ❌ 不該接收 dbClient
    // ...
  }
};
```

### Compute Function 最佳實踐

**Input/Output Contract**
```typescript
type ComputeFunction = (rows: RawRow[]) => AggregatedData;

interface RawRow {
  groupKey: string;      // 由 QueryBuilder 生成的 group identifier
  [key: string]: any;    // Raw DB fields
}

interface AggregatedData {
  dimension: string | Record<string, any>;
  metrics: Record<string, number>;
}[]
```

**Helper Functions**
```typescript
// 使用 utility functions 保持 compute 簡潔
function sum(rows: any[], field: string): number {
  return rows.reduce((acc, row) => acc + (row[field] || 0), 0);
}

function avg(rows: any[], field: string): number {
  return rows.length > 0 ? sum(rows, field) / rows.length : 0;
}

function countUnique(rows: any[], field: string): number {
  return new Set(rows.map(row => row[field])).size;
}

function groupBy<T>(array: T[], keyFn: (item: T) => string): Map<string, T[]> {
  return array.reduce((map, item) => {
    const key = keyFn(item);
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(item);
    return map;
  }, new Map<string, T[]>());
}
```

---

## MetricContract

### 定義

MetricContract 定義單一 metric 的特性和計算方式。

```typescript
interface MetricContract {
  // Metric 名稱
  name: string;

  // 資料類型
  type: 'number' | 'currency' | 'percentage' | 'duration';

  // 聚合方式
  aggregation: 'sum' | 'avg' | 'count' | 'min' | 'max' | 'computed';

  // 語意化欄位名稱 (NOT DB column)
  semanticField: string | null;

  // 可選: 格式化選項
  format?: {
    decimals?: number;
    currency?: string;
    multiplier?: number;
  };

  // 可選: 描述
  description?: string;
}
```

### 使用範例

**範例 1: 簡單聚合 metrics**
```typescript
const totalRevenueMetric: MetricContract = {
  name: 'total_revenue',
  type: 'currency',
  aggregation: 'sum',
  semanticField: 'transaction_amount',
  format: {
    decimals: 2,
    currency: 'USD'
  },
  description: 'Sum of all transaction amounts'
};

const avgOrderValueMetric: MetricContract = {
  name: 'avg_order_value',
  type: 'currency',
  aggregation: 'avg',
  semanticField: 'transaction_amount',
  format: {
    decimals: 2,
    currency: 'USD'
  }
};

const orderCountMetric: MetricContract = {
  name: 'order_count',
  type: 'number',
  aggregation: 'count',
  semanticField: 'order_id',
  description: 'Total number of orders'
};
```

**範例 2: Computed metrics**
```typescript
const conversionRateMetric: MetricContract = {
  name: 'conversion_rate',
  type: 'percentage',
  aggregation: 'computed',  // 需要在 compute 函數中計算
  semanticField: null,      // 不對應單一欄位
  format: {
    decimals: 2,
    multiplier: 100  // Convert 0.15 → 15%
  },
  description: 'Conversions / Visitors * 100'
};

const revenuePerVisitorMetric: MetricContract = {
  name: 'revenue_per_visitor',
  type: 'currency',
  aggregation: 'computed',
  semanticField: null,
  format: {
    decimals: 2,
    currency: 'USD'
  },
  description: 'Total Revenue / Unique Visitors'
};
```

### Aggregation Types 說明

**sum**: 加總
```typescript
// QueryBuilder 生成: SUM(transaction_amount)
// Compute 函數: rows.reduce((sum, row) => sum + row.amount, 0)
```

**avg**: 平均值
```typescript
// QueryBuilder 生成: AVG(transaction_amount)
// Compute 函數: sum(rows, 'amount') / rows.length
```

**count**: 計數
```typescript
// QueryBuilder 生成: COUNT(DISTINCT order_id)
// Compute 函數: rows.length 或 countUnique(rows, 'order_id')
```

**min/max**: 最小/最大值
```typescript
// QueryBuilder 生成: MIN(price), MAX(price)
// Compute 函數: Math.min(...rows.map(r => r.price))
```

**computed**: 衍生指標
```typescript
// QueryBuilder 不生成 SQL (由其他 metrics 計算得出)
// Compute 函數必須實作計算邏輯
```

### 設計原則

**✅ 好的 MetricContract**
- 語意化的 `semanticField` (`'transaction_amount'`, 不是 `'orders.amount'`)
- 清楚的 `type` 和 `aggregation`
- 適當的 `format` 設定
- 有意義的 `name` 和 `description`

**❌ 壞的 MetricContract**
```typescript
// ❌ BAD: 包含 DB schema
const badMetric: MetricContract = {
  name: 'revenue',
  semanticField: 'orders.transaction_amount',  // ❌ DB table.column
  aggregation: 'sum'
};

// ❌ BAD: Type 不匹配
const badMetric2: MetricContract = {
  name: 'conversion_rate',
  type: 'currency',  // ❌ 應該是 'percentage'
  aggregation: 'avg'
};
```

---

## LogicalQuery

### 定義

LogicalQuery 是 Semantic (DimensionSpec + AggregationSpec) 和 Physical (SQL) 之間的中間表示。

```typescript
interface LogicalQuery {
  // SELECT 子句
  select: MetricContract[];

  // GROUP BY 子句 (語意化 dimension names)
  groupBy: string[];

  // WHERE 子句
  where?: FilterCondition[];

  // ORDER BY 子句
  orderBy?: OrderByClause[];

  // LIMIT/OFFSET
  limit?: number;
  offset?: number;
}

interface FilterCondition {
  field: string;  // Semantic field name
  operator: '=' | '!=' | '>' | '<' | '>=' | '<=' | 'IN' | 'LIKE';
  value: any;
}

interface OrderByClause {
  field: string;  // Metric name or dimension
  direction: 'ASC' | 'DESC';
}
```

### 使用範例

**範例 1: 簡單查詢**
```typescript
const query: LogicalQuery = {
  select: [
    { name: 'total_revenue', aggregation: 'sum', semanticField: 'transaction_amount', type: 'currency' }
  ],
  groupBy: ['channel'],
  where: [
    { field: 'date', operator: '>=', value: '2024-01-01' },
    { field: 'date', operator: '<=', value: '2024-01-31' }
  ],
  orderBy: [
    { field: 'total_revenue', direction: 'DESC' }
  ]
};

// DB Dialect 轉為 SQL:
// SELECT
//   user_channels.channel_name AS channel,
//   SUM(orders.transaction_amount) AS total_revenue
// FROM orders
// LEFT JOIN user_channels ON orders.user_id = user_channels.user_id
// WHERE DATE(orders.created_at) >= '2024-01-01'
//   AND DATE(orders.created_at) <= '2024-01-31'
// GROUP BY user_channels.channel_name
// ORDER BY total_revenue DESC
```

**範例 2: 多維度、多指標**
```typescript
const query: LogicalQuery = {
  select: [
    { name: 'total_revenue', aggregation: 'sum', semanticField: 'transaction_amount', type: 'currency' },
    { name: 'order_count', aggregation: 'count', semanticField: 'order_id', type: 'number' },
    { name: 'avg_order_value', aggregation: 'avg', semanticField: 'transaction_amount', type: 'currency' }
  ],
  groupBy: ['channel', 'date'],
  where: [
    { field: 'channel', operator: 'IN', value: ['organic', 'paid'] },
    { field: 'transaction_amount', operator: '>', value: 0 }
  ],
  orderBy: [
    { field: 'date', direction: 'ASC' },
    { field: 'total_revenue', direction: 'DESC' }
  ],
  limit: 100
};
```

### 轉換流程

```
DimensionSpec + AggregationSpec
          ↓
    QueryBuilder.build()
          ↓
     LogicalQuery
          ↓
   DBDialect.toSQL()
          ↓
      SQL String
```

**QueryBuilder 職責**
- 將 semantic dimension names 映射到 LogicalQuery.groupBy
- 將 AggregationSpec.metrics 映射到 LogicalQuery.select
- 將 DimensionSpec.filters 映射到 LogicalQuery.where
- **不生成** SQL strings

**DBDialect 職責**
- 將 LogicalQuery.select 轉為 SQL SELECT 子句
- 將 LogicalQuery.groupBy 轉為實際 DB columns 和 JOIN
- 將 LogicalQuery.where 轉為 SQL WHERE 條件
- 生成完整的 SQL string

### 設計原則

**✅ 好的 LogicalQuery**
- 所有欄位使用 semantic names
- 清楚的結構，易於轉換為 SQL
- 與 DB schema 解耦
- 可以驗證和測試

**❌ 壞的 LogicalQuery**
```typescript
// ❌ BAD: 包含 SQL fragments
const badQuery = {
  select: ['SUM(orders.amount) AS revenue'],  // ❌ SQL string
  groupBy: ['DATE(created_at)']               // ❌ SQL function
};
```

---

## Summary

這四個核心抽象共同構成了 Domain Layer 的基礎:

1. **DimensionSpec**: 定義"如何切片" (語意化維度)
2. **AggregationSpec**: 定義"計算什麼" (metrics + compute logic)
3. **MetricContract**: 定義"單一指標" (name, type, aggregation)
4. **LogicalQuery**: 中間表示 (連接 semantic 和 physical)

**關鍵原則**
- 所有 Domain Models 使用語意化名稱
- 不包含 DB schema 知識
- Pure, testable, reusable
- 透過 Infrastructure Layer 映射到實際 DB

遵循這些定義,確保 Domain Layer 保持純粹和可擴展。
