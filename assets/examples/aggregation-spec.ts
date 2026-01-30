/**
 * AggregationSpec Examples
 *
 * 展示各種 AggregationSpec 的使用範例
 */

import { AggregationSpec, MetricContract } from '../domain/models';

// ============================================================================
// Example 1: 簡單收入聚合
// ============================================================================

export const revenueAggregation: AggregationSpec = {
  name: 'revenue-analysis',

  metrics: [
    {
      name: 'total_revenue',
      type: 'currency',
      aggregation: 'sum',
      semanticField: 'transaction_amount',  // ✅ Semantic, not DB column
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
    }
  ],

  // ✅ GOOD: Pure function, no SQL, no side effects
  compute: (rows) => {
    // Group by dimension key
    const grouped = groupBy(rows, row => row.groupKey);

    return Array.from(grouped.entries()).map(([key, groupRows]) => ({
      dimension: parseDimensionKey(key),
      metrics: {
        total_revenue: sum(groupRows, 'amount'),
        order_count: groupRows.length,
        avg_order_value: avg(groupRows, 'amount')
      }
    }));
  }
};

// ============================================================================
// Example 2: 轉換率分析
// ============================================================================

export const conversionAggregation: AggregationSpec = {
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
      aggregation: 'computed',  // ✅ Derived metric
      semanticField: null,
      format: { decimals: 2, multiplier: 100 }
    }
  ],

  // ✅ GOOD: Compute derived metrics
  compute: (rows) => {
    const grouped = groupBy(rows, row => row.groupKey);

    return Array.from(grouped.entries()).map(([key, groupRows]) => {
      const visitors = countUnique(groupRows, 'visitor_id');
      const conversions = countUnique(groupRows, 'conversion_id');

      return {
        dimension: parseDimensionKey(key),
        metrics: {
          total_visitors: visitors,
          total_conversions: conversions,
          // ✅ GOOD: Compute derived metric from other metrics
          conversion_rate: visitors > 0 ? (conversions / visitors) * 100 : 0
        }
      };
    });
  }
};

// ============================================================================
// Example 3: 多指標電商分析
// ============================================================================

export const ecommerceAggregation: AggregationSpec = {
  name: 'ecommerce-analysis',

  metrics: [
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
      name: 'total_profit',
      type: 'currency',
      aggregation: 'computed',
      semanticField: null,
      format: { decimals: 2, currency: 'USD' }
    },
    {
      name: 'profit_margin',
      type: 'percentage',
      aggregation: 'computed',
      semanticField: null,
      format: { decimals: 2 }
    },
    {
      name: 'units_sold',
      type: 'number',
      aggregation: 'sum',
      semanticField: 'quantity'
    },
    {
      name: 'return_rate',
      type: 'percentage',
      aggregation: 'computed',
      semanticField: null,
      format: { decimals: 2 }
    }
  ],

  compute: (rows) => {
    const grouped = groupBy(rows, row => row.groupKey);

    return Array.from(grouped.entries()).map(([key, groupRows]) => {
      const revenue = sum(groupRows, 'amount');
      const cost = sum(groupRows, 'cost');
      const profit = revenue - cost;
      const returns = countWhere(groupRows, row => row.is_return === true);

      return {
        dimension: parseDimensionKey(key),
        metrics: {
          total_revenue: revenue,
          total_cost: cost,
          total_profit: profit,
          profit_margin: revenue > 0 ? (profit / revenue) * 100 : 0,
          units_sold: sum(groupRows, 'quantity'),
          return_rate: groupRows.length > 0 ? (returns / groupRows.length) * 100 : 0
        }
      };
    });
  }
};

// ============================================================================
// Example 4: 留存率分析 (Cohort Retention)
// ============================================================================

export const retentionAggregation: AggregationSpec = {
  name: 'retention-analysis',

  metrics: [
    {
      name: 'cohort_size',
      type: 'number',
      aggregation: 'count',
      semanticField: 'user_id'
    },
    {
      name: 'returning_users',
      type: 'number',
      aggregation: 'computed',
      semanticField: null
    },
    {
      name: 'retention_rate',
      type: 'percentage',
      aggregation: 'computed',
      semanticField: null,
      format: { decimals: 2 }
    }
  ],

  compute: (rows) => {
    const grouped = groupBy(rows, row => row.groupKey);

    return Array.from(grouped.entries()).map(([key, groupRows]) => {
      const cohortSize = countUnique(groupRows, 'user_id');
      const returningUsers = countWhere(groupRows, row => row.is_returning === true);

      return {
        dimension: parseDimensionKey(key),
        metrics: {
          cohort_size: cohortSize,
          returning_users: returningUsers,
          retention_rate: cohortSize > 0 ? (returningUsers / cohortSize) * 100 : 0
        }
      };
    });
  }
};

// ============================================================================
// Example 5: 時間序列趨勢分析
// ============================================================================

export const trendAggregation: AggregationSpec = {
  name: 'trend-analysis',

  metrics: [
    {
      name: 'current_value',
      type: 'number',
      aggregation: 'sum',
      semanticField: 'metric_value'
    },
    {
      name: 'previous_value',
      type: 'number',
      aggregation: 'computed',  // 需要從前一期資料計算
      semanticField: null
    },
    {
      name: 'growth_rate',
      type: 'percentage',
      aggregation: 'computed',
      semanticField: null,
      format: { decimals: 2 }
    },
    {
      name: 'growth_absolute',
      type: 'number',
      aggregation: 'computed',
      semanticField: null
    }
  ],

  compute: (rows) => {
    // ✅ GOOD: 假設 rows 已經按時間排序
    const grouped = groupBy(rows, row => row.groupKey);
    const sortedKeys = Array.from(grouped.keys()).sort();

    const results = [];
    let previousValue = 0;

    for (const key of sortedKeys) {
      const groupRows = grouped.get(key)!;
      const currentValue = sum(groupRows, 'value');

      results.push({
        dimension: parseDimensionKey(key),
        metrics: {
          current_value: currentValue,
          previous_value: previousValue,
          growth_rate: previousValue > 0
            ? ((currentValue - previousValue) / previousValue) * 100
            : 0,
          growth_absolute: currentValue - previousValue
        }
      });

      previousValue = currentValue;
    }

    return results;
  }
};

// ============================================================================
// Example 6: 多層漏斗分析
// ============================================================================

export const funnelAggregation: AggregationSpec = {
  name: 'funnel-analysis',

  metrics: [
    {
      name: 'step1_visitors',
      type: 'number',
      aggregation: 'count',
      semanticField: 'visitor_id'
    },
    {
      name: 'step2_add_to_cart',
      type: 'number',
      aggregation: 'computed',
      semanticField: null
    },
    {
      name: 'step3_checkout',
      type: 'number',
      aggregation: 'computed',
      semanticField: null
    },
    {
      name: 'step4_purchase',
      type: 'number',
      aggregation: 'computed',
      semanticField: null
    },
    {
      name: 'conversion_rate',
      type: 'percentage',
      aggregation: 'computed',
      semanticField: null,
      format: { decimals: 2 }
    }
  ],

  compute: (rows) => {
    const grouped = groupBy(rows, row => row.groupKey);

    return Array.from(grouped.entries()).map(([key, groupRows]) => {
      const step1 = countUnique(groupRows, 'visitor_id');
      const step2 = countWhere(groupRows, row => row.added_to_cart === true);
      const step3 = countWhere(groupRows, row => row.started_checkout === true);
      const step4 = countWhere(groupRows, row => row.completed_purchase === true);

      return {
        dimension: parseDimensionKey(key),
        metrics: {
          step1_visitors: step1,
          step2_add_to_cart: step2,
          step3_checkout: step3,
          step4_purchase: step4,
          conversion_rate: step1 > 0 ? (step4 / step1) * 100 : 0
        }
      };
    });
  }
};

// ============================================================================
// Example 7: 使用 Registry 管理 Aggregations
// ============================================================================

class AggregationRegistry {
  private static aggregations = new Map<string, AggregationSpec>();

  static register(aggregation: AggregationSpec): void {
    this.aggregations.set(aggregation.name, aggregation);
  }

  static get(name: string): AggregationSpec | undefined {
    return this.aggregations.get(name);
  }

  static getAll(): AggregationSpec[] {
    return Array.from(this.aggregations.values());
  }
}

// Register all aggregations
AggregationRegistry.register(revenueAggregation);
AggregationRegistry.register(conversionAggregation);
AggregationRegistry.register(ecommerceAggregation);
AggregationRegistry.register(retentionAggregation);
AggregationRegistry.register(trendAggregation);
AggregationRegistry.register(funnelAggregation);

// Usage in endpoint
export function resolveAggregation(name: string): AggregationSpec {
  const aggregation = AggregationRegistry.get(name);

  if (!aggregation) {
    throw new Error(`Unknown aggregation: ${name}`);
  }

  return aggregation;
}

// ============================================================================
// Helper Functions (純工具函數)
// ============================================================================

function groupBy<T>(
  array: T[],
  keyFn: (item: T) => string
): Map<string, T[]> {
  return array.reduce((map, item) => {
    const key = keyFn(item);
    if (!map.has(key)) {
      map.set(key, []);
    }
    map.get(key)!.push(item);
    return map;
  }, new Map<string, T[]>());
}

function sum(rows: any[], field: string): number {
  return rows.reduce((acc, row) => acc + (row[field] || 0), 0);
}

function avg(rows: any[], field: string): number {
  return rows.length > 0 ? sum(rows, field) / rows.length : 0;
}

function countUnique(rows: any[], field: string): number {
  return new Set(rows.map(row => row[field])).size;
}

function countWhere(rows: any[], predicate: (row: any) => boolean): number {
  return rows.filter(predicate).length;
}

function parseDimensionKey(key: string): any {
  // Parse composite key (e.g., "organic|2024-01-01" → { channel: 'organic', date: '2024-01-01' })
  const parts = key.split('|');
  if (parts.length === 1) {
    return key;
  }
  // 實際實作需要知道 dimension 順序
  return { value: key };
}

// ============================================================================
// Anti-Patterns (請勿模仿)
// ============================================================================

// ❌ BAD: Aggregation 包含 SQL
const badAggregation: AggregationSpec = {
  name: 'bad-example',
  metrics: [],
  compute: async (rows) => {
    // ❌ 不該在這裡執行 SQL!
    const result = await db.query(`
      SELECT channel, SUM(amount) as revenue
      FROM orders
      GROUP BY channel
    `);
    return result;
  }
};

// ❌ BAD: Aggregation 依賴 DB client
const badAggregation2: AggregationSpec = {
  name: 'bad-example-2',
  metrics: [],
  compute: (rows, dbClient) => {  // ❌ 不該接收 dbClient
    // ...
  }
};

// ❌ BAD: MetricContract 包含 DB column
const badMetric: MetricContract = {
  name: 'revenue',
  type: 'currency',
  aggregation: 'sum',
  semanticField: 'orders.transaction_amount'  // ❌ DB table.column
};

// ✅ GOOD: 使用 semantic field
const goodMetric: MetricContract = {
  name: 'revenue',
  type: 'currency',
  aggregation: 'sum',
  semanticField: 'transaction_amount'  // ✅ Semantic
};

// ============================================================================
// Best Practices
// ============================================================================

/*
✅ DO:
1. compute 函數是 pure function (no side effects)
2. 使用 semantic field names
3. 將 computed metrics 明確標示為 'computed'
4. 使用 helper functions 保持 compute 邏輯簡潔
5. 在 Registry 管理所有 Aggregations

❌ DON'T:
1. 不要在 compute 函數執行 SQL
2. 不要讓 compute 依賴 DB client 或其他 infrastructure
3. 不要在 MetricContract 使用 DB column names
4. 不要在 compute 做 async operations (除非真的需要)
5. 不要讓 Aggregation 知道 data source 細節

Rationale:
- AggregationSpec 是 Domain Layer,應該與 Infrastructure 解耦
- compute 函數應該可以用 mock data 獨立測試
- Semantic fields 讓 Aggregation 可以跨不同 data sources 重用
- Pure functions 易於理解、測試和 debug
*/
