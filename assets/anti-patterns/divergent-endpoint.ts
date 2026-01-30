/**
 * Anti-Pattern: Divergent Endpoint Flow
 *
 * 🚨 這是錯誤的實作方式,請勿模仿!
 *
 * 問題: Endpoint 不遵循標準 8-step pipeline,直接操作 DB 或繞過 Service Layer
 */

import { Request, Response } from 'express';

// ============================================================================
// ❌ BAD Example 1: Endpoint 直接執行 SQL
// ============================================================================

async function badEndpoint1(req: Request, res: Response) {
  try {
    const { startDate, endDate, channel } = req.query;

    // ❌ Endpoint 不該直接操作 DB!
    const db = getDBConnection();

    const result = await db.query(`
      SELECT
        user_channels.channel_name,
        SUM(orders.amount) as revenue,
        COUNT(orders.id) as order_count
      FROM orders
      LEFT JOIN user_channels ON orders.user_id = user_channels.user_id
      WHERE DATE(orders.created_at) >= ?
        AND DATE(orders.created_at) <= ?
        AND user_channels.channel_name = ?
      GROUP BY user_channels.channel_name
    `, [startDate, endDate, channel]);

    // ❌ Endpoint 做資料處理
    const formatted = result.rows.map(row => ({
      channel: row.channel_name,
      revenue: row.revenue,
      orders: row.order_count,
      avgOrderValue: row.revenue / row.order_count
    }));

    res.json({ data: formatted });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ============================================================================
// ❌ BAD Example 2: Endpoint 包含 Business Logic
// ============================================================================

async function badEndpoint2(req: Request, res: Response) {
  const { groupBy, startDate, endDate } = req.query;

  // ❌ 直接 query DB
  const db = getDBConnection();
  const rawData = await db.query('SELECT * FROM orders WHERE ...');

  // ❌ Business logic 在 Endpoint!
  const grouped = {};
  rawData.forEach(row => {
    const key = row[groupBy as string];
    if (!grouped[key]) {
      grouped[key] = {
        revenue: 0,
        orders: 0,
        visitors: new Set()
      };
    }

    grouped[key].revenue += row.amount;
    grouped[key].orders += 1;
    grouped[key].visitors.add(row.visitor_id);
  });

  // ❌ 計算 metrics
  const result = Object.entries(grouped).map(([key, data]) => ({
    [groupBy as string]: key,
    revenue: data.revenue,
    orders: data.orders,
    uniqueVisitors: data.visitors.size,
    conversionRate: (data.orders / data.visitors.size) * 100
  }));

  res.json({ data: result });
}

// ============================================================================
// ❌ BAD Example 3: Endpoint 繞過 Service Layer
// ============================================================================

async function badEndpoint3(req: Request, res: Response) {
  const { channel, startDate, endDate } = req.query;

  // ❌ 直接呼叫 Repository,繞過 Service
  const repository = new OrderRepository();
  const orders = await repository.findByChannel(channel as string, {
    startDate: new Date(startDate as string),
    endDate: new Date(endDate as string)
  });

  // ❌ Endpoint 做 aggregation
  let totalRevenue = 0;
  let totalOrders = 0;

  orders.forEach(order => {
    totalRevenue += order.amount;
    totalOrders += 1;
  });

  const avgOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;

  res.json({
    channel,
    totalRevenue,
    totalOrders,
    avgOrderValue
  });
}

// ============================================================================
// ❌ BAD Example 4: Endpoint 有複雜的條件邏輯
// ============================================================================

async function badEndpoint4(req: Request, res: Response) {
  const { reportType, groupBy, startDate, endDate } = req.query;

  // ❌ 大量的 if-else 處理不同 report types
  let result;

  if (reportType === 'revenue') {
    // ❌ 每個 type 都有不同的 SQL
    const db = getDBConnection();
    result = await db.query(`
      SELECT ${groupBy}, SUM(amount) as revenue
      FROM orders
      WHERE ...
      GROUP BY ${groupBy}
    `);

  } else if (reportType === 'conversion') {
    // ❌ 另一個完全不同的 query
    const db = getDBConnection();
    result = await db.query(`
      SELECT ${groupBy},
        COUNT(DISTINCT visitor_id) as visitors,
        COUNT(DISTINCT CASE WHEN converted THEN visitor_id END) as conversions
      FROM sessions
      WHERE ...
      GROUP BY ${groupBy}
    `);

  } else if (reportType === 'retention') {
    // ❌ 又是另一個 query
    // ... more SQL

  } else if (reportType === 'cohort') {
    // ❌ 更多 SQL
    // ... even more SQL
  }

  // ❌ 每個 type 的 formatting 也不同
  if (reportType === 'revenue') {
    result = formatRevenueData(result);
  } else if (reportType === 'conversion') {
    result = formatConversionData(result);
  }
  // ... more formatting

  res.json({ data: result });
}

// ============================================================================
// ❌ BAD Example 5: Endpoint 做多次 DB Query
// ============================================================================

async function badEndpoint5(req: Request, res: Response) {
  const { channel, startDate, endDate } = req.query;

  const db = getDBConnection();

  // ❌ 多次 query (N+1 problem)
  const channels = await db.query('SELECT DISTINCT channel FROM orders');

  const results = [];

  for (const ch of channels) {
    // ❌ 為每個 channel 執行一次 query
    const revenue = await db.query(`
      SELECT SUM(amount) as total
      FROM orders
      WHERE channel = ?
        AND date >= ? AND date <= ?
    `, [ch.channel, startDate, endDate]);

    const orders = await db.query(`
      SELECT COUNT(*) as count
      FROM orders
      WHERE channel = ?
        AND date >= ? AND date <= ?
    `, [ch.channel, startDate, endDate]);

    results.push({
      channel: ch.channel,
      revenue: revenue[0].total,
      orders: orders[0].count
    });
  }

  res.json({ data: results });
}

// ============================================================================
// 為何有害?
// ============================================================================

/*
1. **違反分層架構**
   - Endpoint Layer 不該包含 business logic 或 data access
   - 應該透過 Service Layer 協調

2. **Code Duplication**
   - 每個 endpoint 都重複相同的 query/aggregation 邏輯
   - 難以維護和更新

3. **無法 Reuse Logic**
   - Aggregation 邏輯綁定在特定 endpoint
   - 其他 endpoint 無法重用

4. **測試困難**
   - 需要 mock DB connection
   - 無法獨立測試 business logic

5. **架構不一致**
   - 不同 endpoints 用不同方式實作
   - 新人難以理解系統

6. **難以擴展**
   - 新增 dimension 或 metric 需要改多個 endpoints
   - 容易出錯

7. **效能問題**
   - N+1 queries
   - 無法利用 query optimization

8. **混亂的職責**
   - Endpoint 同時處理 HTTP, SQL, business logic
   - 違反單一職責原則
*/

// ============================================================================
// ✅ CORRECT Approach: 標準 8-Step Pipeline
// ============================================================================

import { DimensionSpec, AggregationSpec } from '../domain/models';
import { AnalyticsService } from '../services/analytics-service';
import { ChartFormatter } from '../formatters/chart-formatter';

// ✅ GOOD: 遵循標準 pipeline
async function goodEndpoint(req: Request, res: Response) {
  try {
    // ============================================
    // Step 1: Validate Request
    // ============================================
    const { startDate, endDate, groupBy, format } = req.query;

    if (!startDate || !endDate || !groupBy) {
      return res.status(400).json({
        error: 'Missing required parameters'
      });
    }

    // ============================================
    // Step 2: Build DimensionSpec
    // ============================================
    const dimensionSpec: DimensionSpec = {
      dimensions: (groupBy as string).split(','),
      dateRange: {
        start: new Date(startDate as string),
        end: new Date(endDate as string)
      },
      filters: req.query.channel ? {
        channel: (req.query.channel as string).split(',')
      } : undefined
    };

    // ============================================
    // Step 3: Resolve AggregationSpec
    // ============================================
    const aggregationSpec = resolveAggregation('revenue-analysis');

    // ============================================
    // Steps 4-6: Service handles QueryBuilder → Repository → Aggregation
    // ============================================
    const analyticsService = new AnalyticsService();
    const aggregatedData = await analyticsService.aggregate(
      dimensionSpec,
      aggregationSpec
    );

    // ============================================
    // Step 7: Format Result
    // ============================================
    let formattedData;

    if (format === 'chart') {
      const chartFormatter = new ChartFormatter();
      formattedData = chartFormatter.format(aggregatedData, {
        chartType: req.query.chartType as string
      });
    } else {
      formattedData = aggregatedData;
    }

    // ============================================
    // Step 8: Return Response
    // ============================================
    res.status(200).json({
      success: true,
      data: formattedData,
      metadata: {
        dimensions: dimensionSpec.dimensions,
        dateRange: dimensionSpec.dateRange,
        aggregation: aggregationSpec.name
      }
    });

  } catch (error) {
    console.error('Error in endpoint:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
}

// ============================================================================
// ✅ CORRECT: 使用 Registry 處理不同 Report Types
// ============================================================================

// ✅ GOOD: 統一的 endpoint,透過 AggregationRegistry 處理不同 types
async function goodMultiTypeEndpoint(req: Request, res: Response) {
  try {
    const { reportType, groupBy, startDate, endDate } = req.query;

    // Step 1: Validate
    if (!reportType || !groupBy || !startDate || !endDate) {
      return res.status(400).json({ error: 'Missing parameters' });
    }

    // Step 2: Build DimensionSpec (所有 report types 共用)
    const dimensionSpec: DimensionSpec = {
      dimensions: (groupBy as string).split(','),
      dateRange: {
        start: new Date(startDate as string),
        end: new Date(endDate as string)
      }
    };

    // Step 3: Resolve 對應的 AggregationSpec
    // ✅ GOOD: 透過 Registry,不是 if-else
    const aggregationSpec = resolveAggregation(reportType as string);

    if (!aggregationSpec) {
      return res.status(400).json({
        error: `Unknown report type: ${reportType}`
      });
    }

    // Steps 4-6: 統一的 Service 呼叫
    const analyticsService = new AnalyticsService();
    const result = await analyticsService.aggregate(
      dimensionSpec,
      aggregationSpec
    );

    // Step 7-8: 回傳結果
    res.json({
      success: true,
      data: result,
      reportType: aggregationSpec.name
    });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ✅ Helper function: 從 Registry 取得 Aggregation
function resolveAggregation(name: string): AggregationSpec | null {
  // AggregationRegistry 集中管理所有 aggregations
  return AggregationRegistry.get(name);
}

// ============================================================================
// ✅ CORRECT: Service Layer 處理複雜邏輯
// ============================================================================

// ✅ GOOD: Service Layer
class AnalyticsService {
  constructor(
    private queryBuilder: QueryBuilder,
    private repository: AnalyticsRepository
  ) {}

  async aggregate(
    dimensionSpec: DimensionSpec,
    aggregationSpec: AggregationSpec
  ) {
    // Step 4: Build Query
    const logicalQuery = this.queryBuilder.build(
      dimensionSpec,
      aggregationSpec
    );

    // Step 5: Execute Query
    const sql = this.queryBuilder.toSQL(logicalQuery);
    const rawRows = await this.repository.execute(sql);

    // Step 6: Aggregate Result
    const aggregatedData = aggregationSpec.compute(rawRows);

    return aggregatedData;
  }
}

// ============================================================================
// ✅ Benefits of Standard Pipeline
// ============================================================================

/*
✅ Advantages:

1. **一致的架構**
   - 所有 endpoints 遵循相同流程
   - 易於理解和維護

2. **關注點分離**
   - Endpoint: HTTP handling
   - Service: Orchestration
   - Domain: Business logic
   - Infrastructure: Data access

3. **可重用的邏輯**
   - Aggregations 在 Registry 管理
   - 任何 endpoint 都可重用

4. **易於測試**
   - 每一層可獨立測試
   - Mock dependencies 簡單

5. **易於擴展**
   - 新增 aggregation: 只需註冊到 Registry
   - 新增 dimension: 只需更新 QueryBuilder mapping
   - 新增 endpoint: 遵循 template

6. **效能最佳化**
   - QueryBuilder 集中處理 SQL optimization
   - 避免 N+1 queries
   - 可以加 caching layer

7. **清楚的錯誤處理**
   - 每個 step 都可以 validate 和 throw errors
   - Endpoint 統一處理 errors
*/

// ============================================================================
// ✅ Endpoint Template (可重用)
// ============================================================================

// ✅ GOOD: 標準 endpoint factory
function createAnalyticsEndpoint(aggregationName: string) {
  return async (req: Request, res: Response) => {
    try {
      // Step 1: Validate
      const { startDate, endDate, groupBy } = req.query;
      if (!startDate || !endDate || !groupBy) {
        return res.status(400).json({ error: 'Missing parameters' });
      }

      // Step 2: Build DimensionSpec
      const dimensionSpec = buildDimensionSpecFromRequest(req.query);

      // Step 3: Resolve Aggregation
      const aggregationSpec = resolveAggregation(aggregationName);
      if (!aggregationSpec) {
        return res.status(400).json({ error: 'Invalid aggregation' });
      }

      // Steps 4-6: Service
      const service = new AnalyticsService(queryBuilder, repository);
      const result = await service.aggregate(dimensionSpec, aggregationSpec);

      // Step 7: Format (if needed)
      const formatted = formatIfNeeded(result, req.query.format);

      // Step 8: Response
      res.json({ success: true, data: formatted });

    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  };
}

// ✅ Usage: 快速創建多個 endpoints
const revenueEndpoint = createAnalyticsEndpoint('revenue-analysis');
const conversionEndpoint = createAnalyticsEndpoint('conversion-analysis');
const retentionEndpoint = createAnalyticsEndpoint('retention-analysis');

// ============================================================================
// Summary
// ============================================================================

/*
🚨 Never do this in Endpoint:
- ❌ 直接執行 SQL queries
- ❌ 直接呼叫 Repository (繞過 Service)
- ❌ 包含 business logic (aggregation, calculation)
- ❌ 用大量 if-else 處理不同 types
- ❌ 做多次 DB queries (N+1 problem)
- ❌ 重複實作相同的邏輯

✅ Always do this in Endpoint:
- ✅ 遵循標準 8-step pipeline
- ✅ Validate request parameters
- ✅ Build DimensionSpec from request
- ✅ Resolve AggregationSpec from Registry
- ✅ Call Service Layer
- ✅ Format result (if needed)
- ✅ Return HTTP response
- ✅ 保持 Endpoint handler 簡潔 (<50 lines)

Rationale:
- 維持架構一致性
- 促進 code reuse
- 易於測試和維護
- 清楚的職責分離
- 可擴展和可預測
*/

// Dummy implementations for examples
class QueryBuilder {
  build(dimensionSpec: DimensionSpec, aggregationSpec: AggregationSpec) { return null as any; }
  toSQL(query: any) { return ''; }
}
class AnalyticsRepository {
  execute(sql: string) { return Promise.resolve([] as any[]); }
}
class AggregationRegistry {
  static get(name: string) { return null as any; }
}
class OrderRepository {
  findByChannel(channel: string, dateRange: any) { return Promise.resolve([] as any[]); }
}
function getDBConnection() { return null as any; }
function buildDimensionSpecFromRequest(query: any): DimensionSpec { return null as any; }
function formatIfNeeded(data: any, format: any) { return data; }
