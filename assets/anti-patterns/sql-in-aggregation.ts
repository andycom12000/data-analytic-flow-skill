/**
 * Anti-Pattern: SQL in Aggregation
 *
 * 🚨 這是錯誤的實作方式,請勿模仿!
 *
 * 問題: AggregationSpec 的 compute 函數包含 SQL query 或 DB access
 */

import { AggregationSpec } from '../domain/models';

// ============================================================================
// ❌ BAD Example 1: Compute 函數執行 SQL
// ============================================================================

const badAggregation1: AggregationSpec = {
  name: 'revenue-by-channel-bad',
  metrics: [],

  // ❌ 不該在這裡執行 SQL!
  compute: async (rows, dbClient) => {
    // ❌ 直接查詢 DB
    const result = await dbClient.query(`
      SELECT
        user_channels.channel_name as channel,
        SUM(orders.amount) as revenue
      FROM orders
      LEFT JOIN user_channels ON orders.user_id = user_channels.user_id
      GROUP BY user_channels.channel_name
    `);

    return result.rows;
  }
};

// ============================================================================
// ❌ BAD Example 2: Compute 依賴 DB Client
// ============================================================================

const badAggregation2: AggregationSpec = {
  name: 'conversion-bad',
  metrics: [],

  // ❌ 接收 dbClient 作為參數
  compute: async (rows, dbClient, dimensionSpec) => {
    // ❌ 根據 dimension 動態查詢 DB
    const additionalData = await dbClient.query(`
      SELECT visitor_id, conversion_status
      FROM conversions
      WHERE date >= ?
    `, [dimensionSpec.dateRange.start]);

    // 合併資料...
    return mergeData(rows, additionalData);
  }
};

// ============================================================================
// ❌ BAD Example 3: Aggregation 包含 SQL Template
// ============================================================================

const badAggregation3: AggregationSpec = {
  name: 'product-analysis-bad',
  metrics: [],

  // ❌ 在 compute 組裝 SQL
  compute: (rows) => {
    // ❌ 不該在 Domain Layer 知道 SQL syntax
    const sqlTemplate = `
      SELECT product_id, SUM(quantity) as total
      FROM ${rows[0].tableName}
      WHERE category = '${rows[0].category}'
      GROUP BY product_id
    `;

    // ... execute somehow
  }
};

// ============================================================================
// ❌ BAD Example 4: Aggregation 做額外的 DB Lookup
// ============================================================================

const badAggregation4: AggregationSpec = {
  name: 'enriched-revenue-bad',
  metrics: [],

  compute: async (rows) => {
    // ❌ 為每個 row 做額外的 DB query
    const enrichedRows = await Promise.all(
      rows.map(async row => {
        // ❌ N+1 query problem
        const userDetails = await db.query(
          'SELECT * FROM users WHERE id = ?',
          [row.user_id]
        );

        return {
          ...row,
          user_name: userDetails.name,
          user_segment: userDetails.segment
        };
      })
    );

    // 聚合 enriched data...
    return aggregateData(enrichedRows);
  }
};

// ============================================================================
// 為何有害?
// ============================================================================

/*
1. **違反依賴反轉原則**
   - Domain Layer (AggregationSpec) 依賴 Infrastructure (DB)
   - 應該是 Infrastructure 實作 Domain 定義的 interface

2. **無法獨立測試**
   - compute 函數需要真實的 DB connection
   - 無法用 mock data 做單元測試
   - 測試變得複雜且緩慢

3. **無法替換 Data Source**
   - 如果要從 API 或 Cache 取得資料,需要重寫 Aggregation
   - 破壞了抽象化的目的

4. **破壞 Domain Layer 純粹性**
   - Domain Layer 應該只包含 business logic
   - SQL 是 Infrastructure 的實作細節

5. **效能問題**
   - N+1 query problem
   - 無法利用 DB 的聚合能力
   - 資料傳輸量大

6. **安全風險**
   - SQL injection 風險
   - 難以實施 query timeout 和限制
*/

// ============================================================================
// ✅ CORRECT Approach
// ============================================================================

// ✅ GOOD: Aggregation 是 pure function
const goodAggregation: AggregationSpec = {
  name: 'revenue-by-channel-good',

  // ✅ 定義需要的 metrics
  metrics: [
    {
      name: 'total_revenue',
      type: 'currency',
      aggregation: 'sum',
      semanticField: 'transaction_amount',  // ✅ Semantic, not SQL
      format: { decimals: 2, currency: 'USD' }
    },
    {
      name: 'order_count',
      type: 'number',
      aggregation: 'count',
      semanticField: 'order_id'
    }
  ],

  // ✅ GOOD: Pure function, 只接收 raw rows
  compute: (rows) => {
    // ✅ No SQL, no DB access, no side effects
    const grouped = new Map<string, any[]>();

    rows.forEach(row => {
      const key = row.groupKey;
      if (!grouped.has(key)) {
        grouped.set(key, []);
      }
      grouped.get(key)!.push(row);
    });

    return Array.from(grouped.entries()).map(([key, groupRows]) => ({
      dimension: key,
      metrics: {
        // ✅ 純計算,使用已經 fetch 的 row data
        total_revenue: groupRows.reduce((sum, row) => sum + (row.amount || 0), 0),
        order_count: groupRows.length
      }
    }));
  }
};

// ============================================================================
// ✅ CORRECT Architecture
// ============================================================================

/*
正確的資料流:

1. **Endpoint Layer**
   - 接收 HTTP request
   - 建立 DimensionSpec
   - 取得 AggregationSpec

2. **Service Layer**
   - 呼叫 QueryBuilder.build(dimensionSpec, aggregationSpec)
   - 取得 LogicalQuery

3. **Infrastructure Layer (QueryBuilder)**
   - 將 LogicalQuery 轉為 SQL
   - 執行 SQL,取得 raw rows
   - ✅ 所有 SQL 都在這一層!

4. **Service Layer (再次)**
   - 呼叫 aggregationSpec.compute(rawRows)
   - ✅ compute 接收已經 fetch 的資料

5. **Endpoint Layer**
   - 格式化結果
   - 回傳 HTTP response

Key Point:
- SQL 只在 Infrastructure Layer (QueryBuilder, Repository)
- AggregationSpec.compute 接收的是 "已經查詢完成的 raw rows"
- Compute 只做純計算,不做任何 I/O
*/

// ============================================================================
// ✅ 如何處理複雜的資料需求?
// ============================================================================

// 如果 Aggregation 需要多個資料來源的資料:

// ❌ BAD: 在 compute 裡查詢
const badApproach = {
  compute: async (rows) => {
    const userData = await db.query('SELECT ...');  // ❌
    return merge(rows, userData);
  }
};

// ✅ GOOD: 在 QueryBuilder 階段就 JOIN 所有需要的資料
/*
1. AggregationSpec 定義需要的 semantic fields:
   - 'transaction_amount'
   - 'user_segment'  (需要 JOIN users table)
   - 'product_category'  (需要 JOIN products table)

2. QueryBuilder 根據這些 semantic fields,自動決定需要哪些 JOINs

3. SQL 執行後,raw rows 已經包含所有需要的欄位

4. AggregationSpec.compute 直接使用這些欄位做計算

這樣:
- Aggregation 保持純粹
- 所有 DB 邏輯在 Infrastructure
- 可以輕鬆測試和維護
*/

// ============================================================================
// Testing Comparison
// ============================================================================

// ❌ BAD: 需要 DB 才能測試
describe('BadAggregation', () => {
  it('should calculate revenue', async () => {
    const dbClient = await setupTestDatabase();  // ❌ Complex setup
    const result = await badAggregation1.compute([], dbClient);
    // ...
  });
});

// ✅ GOOD: 可以用 mock data 測試
describe('GoodAggregation', () => {
  it('should calculate revenue', () => {
    const mockRows = [
      { groupKey: 'organic', amount: 100 },
      { groupKey: 'organic', amount: 200 },
      { groupKey: 'paid', amount: 300 }
    ];

    const result = goodAggregation.compute(mockRows);  // ✅ Simple!

    expect(result).toEqual([
      { dimension: 'organic', metrics: { total_revenue: 300, order_count: 2 } },
      { dimension: 'paid', metrics: { total_revenue: 300, order_count: 1 } }
    ]);
  });
});

// ============================================================================
// Summary
// ============================================================================

/*
🚨 Never do this:
- ❌ 在 AggregationSpec.compute 執行 SQL
- ❌ 在 AggregationSpec 接收 DB client
- ❌ 在 AggregationSpec 做額外的 DB lookup
- ❌ 在 AggregationSpec 組裝 SQL strings

✅ Always do this:
- ✅ AggregationSpec.compute 是 pure function
- ✅ Compute 只接收 raw rows,不做任何 I/O
- ✅ 所有 SQL 在 Infrastructure Layer (QueryBuilder)
- ✅ 用 MetricContract 定義需要的 semantic fields
- ✅ QueryBuilder 根據 semantic fields 生成 SQL

Rationale:
- 保持 Domain Layer 純粹和可測試
- 維持依賴反轉原則
- 可以輕鬆替換 data source
- 效能更好 (利用 DB 聚合能力)
- 架構清晰,易於維護
*/
