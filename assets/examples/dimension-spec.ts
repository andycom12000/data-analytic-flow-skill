/**
 * DimensionSpec Examples
 *
 * 展示各種 DimensionSpec 的使用範例
 */

import { DimensionSpec } from '../domain/models';

// ============================================================================
// Example 1: 單一維度 - 按渠道分組
// ============================================================================

export const singleDimensionExample: DimensionSpec = {
  // ✅ GOOD: 使用語意化名稱
  dimensions: ['channel'],

  dateRange: {
    start: new Date('2024-01-01'),
    end: new Date('2024-01-31')
  }
};

// ❌ BAD: 不要這樣做
const badSingleDimension = {
  dimensions: ['user_channels.channel_name'],  // ❌ DB schema leakage
  dateRange: { ... }
};

// ============================================================================
// Example 2: 多維度 - 按渠道和日期分組
// ============================================================================

export const multiDimensionExample: DimensionSpec = {
  dimensions: ['channel', 'date'],

  // ✅ GOOD: 使用 timeGrain 指定時間粒度
  timeGrain: 'day',

  dateRange: {
    start: new Date('2024-01-01'),
    end: new Date('2024-03-31')
  }
};

// ============================================================================
// Example 3: 三維度分析 - 渠道 x 地區 x 產品類別
// ============================================================================

export const threeDimensionExample: DimensionSpec = {
  dimensions: ['channel', 'region', 'product_category'],

  dateRange: {
    start: new Date('2024-01-01'),
    end: new Date('2024-12-31')
  },

  // ✅ GOOD: 語意化 filters
  filters: {
    channel: ['organic', 'paid'],  // Only these channels
    region: ['US', 'EU', 'APAC']   // Only these regions
  }
};

// ============================================================================
// Example 4: 時間序列分析 - 不同時間粒度
// ============================================================================

// 按小時分組
export const hourlyAnalysis: DimensionSpec = {
  dimensions: ['date'],
  timeGrain: 'hour',
  dateRange: {
    start: new Date('2024-01-01T00:00:00'),
    end: new Date('2024-01-01T23:59:59')
  }
};

// 按周分組
export const weeklyAnalysis: DimensionSpec = {
  dimensions: ['date'],
  timeGrain: 'week',
  dateRange: {
    start: new Date('2024-01-01'),
    end: new Date('2024-12-31')
  }
};

// 按月分組
export const monthlyAnalysis: DimensionSpec = {
  dimensions: ['date'],
  timeGrain: 'month',
  dateRange: {
    start: new Date('2023-01-01'),
    end: new Date('2024-12-31')
  }
};

// 按季度分組
export const quarterlyAnalysis: DimensionSpec = {
  dimensions: ['date'],
  timeGrain: 'quarter',
  dateRange: {
    start: new Date('2020-01-01'),
    end: new Date('2024-12-31')
  }
};

// ============================================================================
// Example 5: 帶 Filters 的 DimensionSpec
// ============================================================================

export const filteredAnalysis: DimensionSpec = {
  dimensions: ['channel', 'product_category'],

  dateRange: {
    start: new Date('2024-01-01'),
    end: new Date('2024-01-31')
  },

  // ✅ GOOD: 語意化 filter conditions
  filters: {
    // Filter by channel values
    channel: ['organic', 'paid'],

    // Filter by minimum order value
    minOrderValue: 100,

    // Filter by product categories
    product_category: ['electronics', 'clothing'],

    // Filter by customer segment
    customer_segment: ['VIP', 'Regular']
  }
};

// ❌ BAD: 不要在 DimensionSpec 包含 SQL
const badFilteredAnalysis = {
  dimensions: ['channel'],
  filters: {
    // ❌ 不要寫 SQL WHERE clause
    sql: "WHERE orders.amount > 100 AND user_channels.channel_name IN ('organic', 'paid')"
  }
};

// ============================================================================
// Example 6: 無日期範圍 (分析所有歷史資料)
// ============================================================================

export const allTimeAnalysis: DimensionSpec = {
  dimensions: ['channel'],

  // ✅ GOOD: dateRange 是 optional
  // 如果不提供,QueryBuilder 會不加 date filter
};

// ============================================================================
// Example 7: Cohort 分析 - 按首次購買日期分組
// ============================================================================

export const cohortAnalysis: DimensionSpec = {
  dimensions: ['first_purchase_date', 'date'],

  timeGrain: 'month',

  dateRange: {
    start: new Date('2024-01-01'),
    end: new Date('2024-12-31')
  }
};

// QueryBuilder 會將 'first_purchase_date' 映射到:
// DATE_FORMAT(users.first_purchase_date, '%Y-%m')

// ============================================================================
// Example 8: 用戶分群分析
// ============================================================================

export const segmentAnalysis: DimensionSpec = {
  dimensions: ['customer_segment', 'date'],

  timeGrain: 'week',

  dateRange: {
    start: new Date('2024-01-01'),
    end: new Date('2024-03-31')
  }
};

// QueryBuilder 會將 'customer_segment' 映射到:
// CASE
//   WHEN users.total_orders > 10 THEN 'VIP'
//   WHEN users.total_orders > 5 THEN 'Regular'
//   ELSE 'New'
// END

// ============================================================================
// Example 9: 動態維度組合
// ============================================================================

// 工廠函數,根據用戶選擇動態建立 DimensionSpec
export function buildDimensionSpec(
  selectedDimensions: string[],
  startDate: Date,
  endDate: Date,
  options?: {
    timeGrain?: 'hour' | 'day' | 'week' | 'month';
    filters?: Record<string, any>;
  }
): DimensionSpec {
  return {
    dimensions: selectedDimensions,
    timeGrain: options?.timeGrain,
    dateRange: { start: startDate, end: endDate },
    filters: options?.filters
  };
}

// Usage:
const dynamicSpec = buildDimensionSpec(
  ['channel', 'region'],
  new Date('2024-01-01'),
  new Date('2024-01-31'),
  {
    timeGrain: 'day',
    filters: { channel: ['organic'] }
  }
);

// ============================================================================
// Example 10: 從 HTTP Request 建立 DimensionSpec
// ============================================================================

export function dimensionSpecFromRequest(query: any): DimensionSpec {
  // Parse query parameters
  const dimensions = query.groupBy ? query.groupBy.split(',') : [];
  const startDate = new Date(query.startDate);
  const endDate = new Date(query.endDate);

  // Build filters
  const filters: Record<string, any> = {};

  if (query.channels) {
    filters.channel = query.channels.split(',');
  }

  if (query.minRevenue) {
    filters.minRevenue = Number(query.minRevenue);
  }

  if (query.regions) {
    filters.region = query.regions.split(',');
  }

  // ✅ GOOD: 建立語意化的 DimensionSpec
  return {
    dimensions,
    timeGrain: query.timeGrain,
    dateRange: { start: startDate, end: endDate },
    filters: Object.keys(filters).length > 0 ? filters : undefined
  };
}

// Example HTTP Request:
// GET /api/analytics?groupBy=channel,date&startDate=2024-01-01&endDate=2024-01-31&timeGrain=day&channels=organic,paid

// ============================================================================
// Type Definitions (參考)
// ============================================================================

interface DimensionSpec {
  // 要分組的維度 (語意化名稱)
  dimensions: string[];

  // 時間粒度
  timeGrain?: 'hour' | 'day' | 'week' | 'month' | 'quarter' | 'year';

  // 日期範圍
  dateRange?: {
    start: Date;
    end: Date;
  };

  // 過濾條件 (語意化)
  filters?: Record<string, any>;

  // 排序 (optional)
  orderBy?: Array<{
    field: string;
    direction: 'ASC' | 'DESC';
  }>;

  // 分頁 (optional)
  limit?: number;
  offset?: number;
}

// ============================================================================
// Best Practices
// ============================================================================

/*
✅ DO:
1. 使用語意化的 dimension names ('channel', 'date', 'region')
2. 使用 timeGrain 指定時間粒度
3. 使用 filters 做語意化過濾
4. 保持 DimensionSpec 與 DB schema 解耦
5. 使用工廠函數建立 DimensionSpec

❌ DON'T:
1. 不要在 dimensions 包含 DB table/column names
2. 不要在 filters 寫 SQL WHERE clauses
3. 不要在 DimensionSpec 包含 JOIN 邏輯
4. 不要硬編碼 DB-specific 資料型別
5. 不要讓 DimensionSpec 知道 data source 細節

Rationale:
- DimensionSpec 是 Domain Layer 的一部分
- 它定義 "業務需求",不是 "如何實作"
- QueryBuilder 負責將 semantic → physical
- 這樣可以輕鬆替換 data source (DB → API → Cache)
*/
