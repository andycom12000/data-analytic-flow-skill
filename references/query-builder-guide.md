# Query Builder 架構指南

這份文件詳細說明 QueryBuilder 的架構設計和實作指南,包含 Semantic → Physical 轉換機制。

---

## Overview

QueryBuilder 是 **Domain Layer 和 Infrastructure Layer 之間的橋樑**,負責將語意化的查詢需求轉換為可執行的 SQL。

### 核心職責

```
Input:  DimensionSpec + AggregationSpec (Semantic)
Process: Build LogicalQuery (Intermediate)
Output: SQL String (Physical)
```

**兩階段轉換**
1. **Stage 1: Semantic → Logical** (QueryBuilder)
   - DimensionSpec.dimensions → LogicalQuery.groupBy
   - AggregationSpec.metrics → LogicalQuery.select
   - DimensionSpec.filters → LogicalQuery.where

2. **Stage 2: Logical → Physical** (DBDialect)
   - LogicalQuery.groupBy → SQL GROUP BY + JOINs
   - LogicalQuery.select → SQL SELECT with aggregations
   - LogicalQuery.where → SQL WHERE conditions

### 為何需要兩階段?

**單一職責原則**
- QueryBuilder: 理解 business semantics
- DBDialect: 理解 DB schema 和 SQL syntax

**可測試性**
- LogicalQuery 可以獨立驗證
- 不需要真實 DB 就能測試 semantic → logical 轉換

**可擴展性**
- 新增 dimension 只需更新 mapping
- 更換 DB (PostgreSQL → MySQL) 只需更新 DBDialect
- Business logic 不受影響

---

## QueryBuilder 實作

### Class Structure

```typescript
class QueryBuilder {
  constructor(
    private dimensionMapping: DimensionMappingConfig,
    private dbDialect: IDBDialect
  ) {}

  // 主要入口
  build(
    dimensionSpec: DimensionSpec,
    aggregationSpec: AggregationSpec
  ): LogicalQuery {
    return {
      select: this.buildSelect(aggregationSpec.metrics),
      groupBy: this.buildGroupBy(dimensionSpec.dimensions, dimensionSpec.timeGrain),
      where: this.buildWhere(dimensionSpec.dateRange, dimensionSpec.filters),
      orderBy: this.buildOrderBy(dimensionSpec.orderBy)
    };
  }

  // 將 LogicalQuery 轉為 SQL
  toSQL(logicalQuery: LogicalQuery): string {
    return this.dbDialect.generate(logicalQuery);
  }
}
```

### Dimension Mapping Configuration

DimensionMapping 定義 semantic name → DB schema 的對應關係。

```typescript
interface DimensionMappingConfig {
  // Dimension name → DB expression
  dimensions: Record<string, DimensionMapping>;

  // 預設的 table 和 joins
  baseTable: string;
  joins: JoinConfig[];
}

interface DimensionMapping {
  // DB 欄位或表達式
  expression: string;

  // 需要的 JOIN (如果有)
  requiredJoins?: string[];

  // 資料類型
  type: 'string' | 'number' | 'date' | 'boolean';

  // 是否可以 group by
  groupable: boolean;
}

interface JoinConfig {
  name: string;
  type: 'LEFT' | 'INNER';
  table: string;
  on: string;
}
```

**範例: 完整的 Dimension Mapping**
```typescript
const dimensionMapping: DimensionMappingConfig = {
  baseTable: 'orders',

  joins: [
    {
      name: 'user_channels',
      type: 'LEFT',
      table: 'user_channels',
      on: 'orders.user_id = user_channels.user_id'
    },
    {
      name: 'users',
      type: 'LEFT',
      table: 'users',
      on: 'orders.user_id = users.id'
    },
    {
      name: 'products',
      type: 'LEFT',
      table: 'products',
      on: 'orders.product_id = products.id'
    }
  ],

  dimensions: {
    // 簡單欄位
    'channel': {
      expression: 'user_channels.channel_name',
      requiredJoins: ['user_channels'],
      type: 'string',
      groupable: true
    },

    // 日期轉換
    'date': {
      expression: 'DATE(orders.created_at)',
      requiredJoins: [],
      type: 'date',
      groupable: true
    },

    // 複雜表達式
    'hour': {
      expression: 'DATE_FORMAT(orders.created_at, "%Y-%m-%d %H:00:00")',
      requiredJoins: [],
      type: 'date',
      groupable: true
    },

    // 需要 JOIN 的 dimension
    'region': {
      expression: 'users.region',
      requiredJoins: ['users'],
      type: 'string',
      groupable: true
    },

    'product_category': {
      expression: 'products.category',
      requiredJoins: ['products'],
      type: 'string',
      groupable: true
    },

    // CASE WHEN 表達式
    'customer_segment': {
      expression: `
        CASE
          WHEN users.total_orders > 10 THEN 'VIP'
          WHEN users.total_orders > 5 THEN 'Regular'
          ELSE 'New'
        END
      `,
      requiredJoins: ['users'],
      type: 'string',
      groupable: true
    }
  }
};
```

### Building GroupBy Clause

```typescript
class QueryBuilder {
  private buildGroupBy(
    dimensions: string[],
    timeGrain?: TimeGrain
  ): string[] {
    const groupByFields: string[] = [];

    for (const dim of dimensions) {
      const mapping = this.dimensionMapping.dimensions[dim];
      if (!mapping) {
        throw new Error(`Unknown dimension: ${dim}`);
      }

      if (!mapping.groupable) {
        throw new Error(`Dimension ${dim} is not groupable`);
      }

      // 如果是 date dimension 且有 timeGrain, 應用轉換
      if (dim === 'date' && timeGrain) {
        groupByFields.push(this.applyTimeGrain('date', timeGrain));
      } else {
        groupByFields.push(dim);  // 保持 semantic name
      }
    }

    return groupByFields;
  }

  private applyTimeGrain(dimension: string, grain: TimeGrain): string {
    // 回傳 semantic name + grain
    // DBDialect 會負責轉為實際 SQL
    return `${dimension}:${grain}`;
  }
}
```

### Building Select Clause

```typescript
class QueryBuilder {
  private buildSelect(metrics: MetricContract[]): MetricContract[] {
    // 驗證 semantic fields 存在
    for (const metric of metrics) {
      if (metric.semanticField && metric.aggregation !== 'computed') {
        if (!this.isValidSemanticField(metric.semanticField)) {
          throw new Error(`Unknown semantic field: ${metric.semanticField}`);
        }
      }
    }

    // 回傳 metrics as-is (DBDialect 會轉為 SQL)
    return metrics;
  }

  private isValidSemanticField(field: string): boolean {
    // 檢查是否在 semantic field registry
    const validFields = [
      'transaction_amount',
      'order_id',
      'visitor_id',
      'conversion_id',
      // ... more fields
    ];
    return validFields.includes(field);
  }
}
```

### Building Where Clause

```typescript
class QueryBuilder {
  private buildWhere(
    dateRange?: DateRange,
    filters?: Record<string, any>
  ): FilterCondition[] {
    const conditions: FilterCondition[] = [];

    // Date range filters
    if (dateRange) {
      conditions.push({
        field: 'date',  // Semantic field
        operator: '>=',
        value: dateRange.start
      });
      conditions.push({
        field: 'date',
        operator: '<=',
        value: dateRange.end
      });
    }

    // Other filters
    if (filters) {
      for (const [key, value] of Object.entries(filters)) {
        if (Array.isArray(value)) {
          conditions.push({
            field: key,
            operator: 'IN',
            value: value
          });
        } else {
          conditions.push({
            field: key,
            operator: '=',
            value: value
          });
        }
      }
    }

    return conditions;
  }
}
```

---

## DB Dialect 實作

DBDialect 負責將 LogicalQuery 轉為實際的 SQL string。

### Interface Definition

```typescript
interface IDBDialect {
  // 主要方法: LogicalQuery → SQL
  generate(query: LogicalQuery): string;

  // Helper methods
  buildSelectClause(metrics: MetricContract[]): string;
  buildFromClause(requiredJoins: string[]): string;
  buildWhereClause(conditions: FilterCondition[]): string;
  buildGroupByClause(dimensions: string[]): string;
  buildOrderByClause(orderBy: OrderByClause[]): string;

  // Field mapping
  mapSemanticFieldToSQL(semanticField: string): string;
  mapDimensionToSQL(dimension: string): string;
}
```

### MySQL Dialect 實作

```typescript
class MySQLDialect implements IDBDialect {
  constructor(
    private dimensionMapping: DimensionMappingConfig,
    private semanticFieldMapping: Record<string, string>
  ) {}

  generate(query: LogicalQuery): string {
    // 決定需要哪些 JOINs
    const requiredJoins = this.determineRequiredJoins(
      query.groupBy,
      query.select
    );

    const selectClause = this.buildSelectClause(query.select);
    const fromClause = this.buildFromClause(requiredJoins);
    const whereClause = this.buildWhereClause(query.where || []);
    const groupByClause = this.buildGroupByClause(query.groupBy);
    const orderByClause = this.buildOrderByClause(query.orderBy || []);
    const limitClause = query.limit ? `LIMIT ${query.limit}` : '';
    const offsetClause = query.offset ? `OFFSET ${query.offset}` : '';

    return `
      SELECT ${selectClause}
      ${fromClause}
      ${whereClause ? 'WHERE ' + whereClause : ''}
      ${groupByClause ? 'GROUP BY ' + groupByClause : ''}
      ${orderByClause ? 'ORDER BY ' + orderByClause : ''}
      ${limitClause}
      ${offsetClause}
    `.trim().replace(/\s+/g, ' ');
  }

  buildSelectClause(metrics: MetricContract[]): string {
    const selectFields: string[] = [];

    for (const metric of metrics) {
      if (metric.aggregation === 'computed') {
        // Computed metrics 不在 SQL 中計算
        continue;
      }

      const sqlField = this.mapSemanticFieldToSQL(metric.semanticField!);
      const aggregationSQL = this.getAggregationSQL(metric.aggregation, sqlField);

      selectFields.push(`${aggregationSQL} AS ${metric.name}`);
    }

    return selectFields.join(', ');
  }

  private getAggregationSQL(aggregation: string, field: string): string {
    switch (aggregation) {
      case 'sum':
        return `SUM(${field})`;
      case 'avg':
        return `AVG(${field})`;
      case 'count':
        return `COUNT(DISTINCT ${field})`;
      case 'min':
        return `MIN(${field})`;
      case 'max':
        return `MAX(${field})`;
      default:
        throw new Error(`Unknown aggregation: ${aggregation}`);
    }
  }

  buildFromClause(requiredJoins: string[]): string {
    const baseTable = this.dimensionMapping.baseTable;
    let fromClause = `FROM ${baseTable}`;

    for (const joinName of requiredJoins) {
      const join = this.dimensionMapping.joins.find(j => j.name === joinName);
      if (!join) {
        throw new Error(`Unknown join: ${joinName}`);
      }

      fromClause += `\n  ${join.type} JOIN ${join.table} ON ${join.on}`;
    }

    return fromClause;
  }

  buildWhereClause(conditions: FilterCondition[]): string {
    if (conditions.length === 0) return '';

    const whereParts = conditions.map(condition => {
      const sqlField = this.mapFilterFieldToSQL(condition.field);
      return this.buildConditionSQL(sqlField, condition.operator, condition.value);
    });

    return whereParts.join(' AND ');
  }

  private buildConditionSQL(field: string, operator: string, value: any): string {
    switch (operator) {
      case 'IN':
        const values = (value as any[]).map(v => this.escapeValue(v)).join(', ');
        return `${field} IN (${values})`;

      case 'LIKE':
        return `${field} LIKE ${this.escapeValue(value)}`;

      default:
        return `${field} ${operator} ${this.escapeValue(value)}`;
    }
  }

  buildGroupByClause(dimensions: string[]): string {
    if (dimensions.length === 0) return '';

    const groupByFields = dimensions.map(dim => {
      // 處理 timeGrain (e.g., 'date:day')
      if (dim.includes(':')) {
        const [dimension, grain] = dim.split(':');
        return this.applyTimeGrainSQL(dimension, grain as TimeGrain);
      }

      return this.mapDimensionToSQL(dim);
    });

    return groupByFields.join(', ');
  }

  private applyTimeGrainSQL(dimension: string, grain: TimeGrain): string {
    const baseExpression = this.mapDimensionToSQL(dimension);

    switch (grain) {
      case 'hour':
        return `DATE_FORMAT(${baseExpression}, '%Y-%m-%d %H:00:00')`;
      case 'day':
        return `DATE(${baseExpression})`;
      case 'week':
        return `DATE_FORMAT(${baseExpression}, '%Y-%u')`;
      case 'month':
        return `DATE_FORMAT(${baseExpression}, '%Y-%m')`;
      case 'quarter':
        return `CONCAT(YEAR(${baseExpression}), '-Q', QUARTER(${baseExpression}))`;
      case 'year':
        return `YEAR(${baseExpression})`;
      default:
        return baseExpression;
    }
  }

  mapSemanticFieldToSQL(semanticField: string): string {
    const mapping = this.semanticFieldMapping[semanticField];
    if (!mapping) {
      throw new Error(`Unknown semantic field: ${semanticField}`);
    }
    return mapping;
  }

  mapDimensionToSQL(dimension: string): string {
    const mapping = this.dimensionMapping.dimensions[dimension];
    if (!mapping) {
      throw new Error(`Unknown dimension: ${dimension}`);
    }
    return mapping.expression;
  }

  private determineRequiredJoins(
    groupBy: string[],
    select: MetricContract[]
  ): string[] {
    const joins = new Set<string>();

    // From groupBy dimensions
    for (const dim of groupBy) {
      const cleanDim = dim.split(':')[0];  // Remove timeGrain suffix
      const mapping = this.dimensionMapping.dimensions[cleanDim];
      if (mapping?.requiredJoins) {
        mapping.requiredJoins.forEach(j => joins.add(j));
      }
    }

    // From select metrics (if they reference dimensions)
    for (const metric of select) {
      if (metric.semanticField) {
        const fieldMapping = this.semanticFieldMapping[metric.semanticField];
        // 檢查是否需要額外的 JOIN
        // (這個邏輯取決於你的 schema 設計)
      }
    }

    return Array.from(joins);
  }

  private escapeValue(value: any): string {
    if (typeof value === 'string') {
      return `'${value.replace(/'/g, "''")}'`;
    }
    if (value instanceof Date) {
      return `'${value.toISOString().split('T')[0]}'`;
    }
    return String(value);
  }
}
```

### Semantic Field Mapping

```typescript
const semanticFieldMapping: Record<string, string> = {
  // Transaction fields
  'transaction_amount': 'orders.amount',
  'order_id': 'orders.id',
  'transaction_id': 'orders.transaction_id',

  // User fields
  'visitor_id': 'sessions.visitor_id',
  'user_id': 'orders.user_id',

  // Conversion fields
  'conversion_id': 'conversions.id',
  'conversion_value': 'conversions.value',

  // Product fields
  'product_price': 'products.price',
  'product_cost': 'products.cost',

  // Add more as needed...
};
```

---

## 使用範例

### 端到端流程

```typescript
// 1. 定義 DimensionSpec 和 AggregationSpec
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
    {
      name: 'total_revenue',
      type: 'currency',
      aggregation: 'sum',
      semanticField: 'transaction_amount'
    },
    {
      name: 'order_count',
      type: 'number',
      aggregation: 'count',
      semanticField: 'order_id'
    }
  ],
  compute: (rows) => { /* ... */ }
};

// 2. 建立 QueryBuilder
const dialect = new MySQLDialect(dimensionMapping, semanticFieldMapping);
const queryBuilder = new QueryBuilder(dimensionMapping, dialect);

// 3. Build LogicalQuery
const logicalQuery = queryBuilder.build(dimensionSpec, aggregationSpec);

console.log(logicalQuery);
// {
//   select: [
//     { name: 'total_revenue', aggregation: 'sum', semanticField: 'transaction_amount', ... },
//     { name: 'order_count', aggregation: 'count', semanticField: 'order_id', ... }
//   ],
//   groupBy: ['channel', 'date:day'],
//   where: [
//     { field: 'date', operator: '>=', value: '2024-01-01' },
//     { field: 'date', operator: '<=', value: '2024-01-31' },
//     { field: 'channel', operator: 'IN', value: ['organic', 'paid'] }
//   ]
// }

// 4. 轉為 SQL
const sql = queryBuilder.toSQL(logicalQuery);

console.log(sql);
// SELECT
//   user_channels.channel_name AS channel,
//   DATE(orders.created_at) AS date,
//   SUM(orders.amount) AS total_revenue,
//   COUNT(DISTINCT orders.id) AS order_count
// FROM orders
// LEFT JOIN user_channels ON orders.user_id = user_channels.user_id
// WHERE DATE(orders.created_at) >= '2024-01-01'
//   AND DATE(orders.created_at) <= '2024-01-31'
//   AND user_channels.channel_name IN ('organic', 'paid')
// GROUP BY user_channels.channel_name, DATE(orders.created_at)
```

---

## 最佳實踐

### 1. Dimension Mapping 設計原則

**✅ 好的設計**
- 語意化的 dimension names
- 明確的 requiredJoins
- 清楚的 type 定義
- Groupable flag

**❌ 壞的設計**
```typescript
// ❌ BAD: Dimension name 就是 DB column
'user_channels.channel_name': { ... }

// ✅ GOOD: Semantic name
'channel': { expression: 'user_channels.channel_name', ... }
```

### 2. 處理複雜 Expressions

當 dimension 需要複雜的 SQL expression:

```typescript
// 範例: 使用者生命週期階段
'user_lifecycle_stage': {
  expression: `
    CASE
      WHEN DATEDIFF(NOW(), users.first_purchase_date) <= 30 THEN 'New'
      WHEN DATEDIFF(NOW(), users.last_purchase_date) <= 90 THEN 'Active'
      WHEN DATEDIFF(NOW(), users.last_purchase_date) <= 365 THEN 'At Risk'
      ELSE 'Churned'
    END
  `.trim(),
  requiredJoins: ['users'],
  type: 'string',
  groupable: true
}
```

### 3. 處理 Time Grains

統一的 time grain 處理:

```typescript
// 在 DBDialect 中集中處理
private applyTimeGrainSQL(dimension: string, grain: TimeGrain): string {
  const mapping = this.dimensionMapping.dimensions[dimension];
  const baseExpression = mapping.expression;

  // 確保 base expression 是 datetime type
  if (mapping.type !== 'date') {
    throw new Error(`Cannot apply time grain to non-date dimension: ${dimension}`);
  }

  // Apply grain transformation
  switch (grain) {
    case 'hour': return `DATE_FORMAT(${baseExpression}, '%Y-%m-%d %H:00:00')`;
    case 'day': return `DATE(${baseExpression})`;
    // ... more grains
  }
}
```

### 4. JOIN 優化

只加載必要的 JOINs:

```typescript
private determineRequiredJoins(
  groupBy: string[],
  select: MetricContract[]
): string[] {
  const joins = new Set<string>();

  // 從 dimensions 收集
  for (const dim of groupBy) {
    const mapping = this.dimensionMapping.dimensions[dim.split(':')[0]];
    mapping?.requiredJoins?.forEach(j => joins.add(j));
  }

  // 從 metrics 收集 (如果 semantic field 需要 JOIN)
  // ...

  return Array.from(joins);
}
```

### 5. SQL Injection 防護

**永遠** escape user input:

```typescript
private escapeValue(value: any): string {
  if (typeof value === 'string') {
    // 防止 SQL injection
    return `'${value.replace(/'/g, "''")}'`;
  }
  // ... handle other types
}

// 更好的做法: 使用 parameterized queries
generateParameterized(query: LogicalQuery): { sql: string; params: any[] } {
  // Return SQL with placeholders + params array
  // 讓 DB driver 處理 escaping
}
```

---

## Testing Strategy

### 測試 QueryBuilder

```typescript
describe('QueryBuilder', () => {
  it('should build LogicalQuery from DimensionSpec + AggregationSpec', () => {
    const dimensionSpec: DimensionSpec = {
      dimensions: ['channel'],
      dateRange: { start: new Date('2024-01-01'), end: new Date('2024-01-31') }
    };

    const aggregationSpec: AggregationSpec = {
      name: 'test',
      metrics: [
        { name: 'revenue', aggregation: 'sum', semanticField: 'transaction_amount', type: 'currency' }
      ],
      compute: () => []
    };

    const query = queryBuilder.build(dimensionSpec, aggregationSpec);

    expect(query.groupBy).toEqual(['channel']);
    expect(query.select).toHaveLength(1);
    expect(query.where).toHaveLength(2);  // dateRange creates 2 conditions
  });
});
```

### 測試 DBDialect

```typescript
describe('MySQLDialect', () => {
  it('should generate correct SQL for simple query', () => {
    const logicalQuery: LogicalQuery = {
      select: [
        { name: 'revenue', aggregation: 'sum', semanticField: 'transaction_amount', type: 'currency' }
      ],
      groupBy: ['channel'],
      where: [
        { field: 'date', operator: '>=', value: '2024-01-01' }
      ]
    };

    const sql = dialect.generate(logicalQuery);

    expect(sql).toContain('SUM(orders.amount) AS revenue');
    expect(sql).toContain('LEFT JOIN user_channels');
    expect(sql).toContain("DATE(orders.created_at) >= '2024-01-01'");
    expect(sql).toContain('GROUP BY user_channels.channel_name');
  });

  it('should handle time grains correctly', () => {
    const logicalQuery: LogicalQuery = {
      select: [],
      groupBy: ['date:week'],
      where: []
    };

    const sql = dialect.generate(logicalQuery);

    expect(sql).toContain("DATE_FORMAT(orders.created_at, '%Y-%u')");
  });
});
```

---

## Summary

QueryBuilder 和 DBDialect 共同實現了 Semantic → Physical 的轉換:

1. **QueryBuilder**: 理解 business semantics，建立 LogicalQuery
2. **DBDialect**: 理解 DB schema，生成 SQL
3. **DimensionMapping**: 定義 semantic ↔ physical 對應關係
4. **兩階段轉換**: 保持關注點分離,提高可測試性和可維護性

**關鍵原則**
- Domain Layer 只知道 semantic names
- Infrastructure Layer 知道 DB schema
- 透過 configuration 而非 code 定義 mapping
- 保持 SQL 生成邏輯集中在 DBDialect

遵循這些原則,系統可以輕鬆應對 schema 變更、DB 遷移和新 dimension 的新增。
