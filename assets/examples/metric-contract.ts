/**
 * MetricContract Examples
 *
 * 展示各種 MetricContract 的定義範例
 */

import { MetricContract } from '../domain/models';

// ============================================================================
// Example 1: 簡單數值指標
// ============================================================================

export const orderCountMetric: MetricContract = {
  name: 'order_count',
  type: 'number',
  aggregation: 'count',
  semanticField: 'order_id',
  description: 'Total number of orders'
};

export const uniqueVisitorsMetric: MetricContract = {
  name: 'unique_visitors',
  type: 'number',
  aggregation: 'count',  // COUNT(DISTINCT visitor_id)
  semanticField: 'visitor_id',
  description: 'Count of unique visitors'
};

export const unitsSoldMetric: MetricContract = {
  name: 'units_sold',
  type: 'number',
  aggregation: 'sum',
  semanticField: 'quantity',
  description: 'Total number of units sold'
};

// ============================================================================
// Example 2: 貨幣指標
// ============================================================================

export const totalRevenueMetric: MetricContract = {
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

export const avgOrderValueMetric: MetricContract = {
  name: 'avg_order_value',
  type: 'currency',
  aggregation: 'avg',
  semanticField: 'transaction_amount',
  format: {
    decimals: 2,
    currency: 'USD'
  },
  description: 'Average transaction amount per order'
};

export const minPurchaseMetric: MetricContract = {
  name: 'min_purchase',
  type: 'currency',
  aggregation: 'min',
  semanticField: 'transaction_amount',
  format: {
    decimals: 2,
    currency: 'USD'
  },
  description: 'Minimum transaction amount'
};

export const maxPurchaseMetric: MetricContract = {
  name: 'max_purchase',
  type: 'currency',
  aggregation: 'max',
  semanticField: 'transaction_amount',
  format: {
    decimals: 2,
    currency: 'USD'
  },
  description: 'Maximum transaction amount'
};

// ============================================================================
// Example 3: 百分比指標 (Computed)
// ============================================================================

export const conversionRateMetric: MetricContract = {
  name: 'conversion_rate',
  type: 'percentage',
  aggregation: 'computed',  // ✅ 需要在 compute 函數計算
  semanticField: null,      // ✅ 不對應單一欄位
  format: {
    decimals: 2,
    multiplier: 100  // Convert 0.15 → 15%
  },
  description: 'Percentage of visitors who converted (conversions / visitors * 100)'
};

export const returnRateMetric: MetricContract = {
  name: 'return_rate',
  type: 'percentage',
  aggregation: 'computed',
  semanticField: null,
  format: {
    decimals: 2
  },
  description: 'Percentage of orders that were returned'
};

export const profitMarginMetric: MetricContract = {
  name: 'profit_margin',
  type: 'percentage',
  aggregation: 'computed',
  semanticField: null,
  format: {
    decimals: 2
  },
  description: 'Profit as a percentage of revenue ((revenue - cost) / revenue * 100)'
};

export const retentionRateMetric: MetricContract = {
  name: 'retention_rate',
  type: 'percentage',
  aggregation: 'computed',
  semanticField: null,
  format: {
    decimals: 2
  },
  description: 'Percentage of users who returned after first purchase'
};

// ============================================================================
// Example 4: 衍生指標 (需要多個 base metrics)
// ============================================================================

export const revenuePerVisitorMetric: MetricContract = {
  name: 'revenue_per_visitor',
  type: 'currency',
  aggregation: 'computed',
  semanticField: null,
  format: {
    decimals: 2,
    currency: 'USD'
  },
  description: 'Average revenue per unique visitor (total_revenue / unique_visitors)'
};

export const customerLifetimeValueMetric: MetricContract = {
  name: 'customer_lifetime_value',
  type: 'currency',
  aggregation: 'computed',
  semanticField: null,
  format: {
    decimals: 2,
    currency: 'USD'
  },
  description: 'Average total revenue per customer over their lifetime'
};

export const costPerAcquisitionMetric: MetricContract = {
  name: 'cost_per_acquisition',
  type: 'currency',
  aggregation: 'computed',
  semanticField: null,
  format: {
    decimals: 2,
    currency: 'USD'
  },
  description: 'Marketing cost divided by number of new customers'
};

// ============================================================================
// Example 5: 時間相關指標
// ============================================================================

export const avgSessionDurationMetric: MetricContract = {
  name: 'avg_session_duration',
  type: 'duration',
  aggregation: 'avg',
  semanticField: 'session_duration_seconds',
  format: {
    decimals: 0  // Display as whole seconds
  },
  description: 'Average session duration in seconds'
};

export const totalTimeOnSiteMetric: MetricContract = {
  name: 'total_time_on_site',
  type: 'duration',
  aggregation: 'sum',
  semanticField: 'session_duration_seconds',
  format: {
    decimals: 0
  },
  description: 'Total time spent on site across all sessions'
};

// ============================================================================
// Example 6: 比率和倍數指標
// ============================================================================

export const roasMetric: MetricContract = {
  name: 'roas',  // Return on Ad Spend
  type: 'number',
  aggregation: 'computed',
  semanticField: null,
  format: {
    decimals: 2
  },
  description: 'Return on ad spend (revenue / ad_cost)'
};

export const basketSizeMetric: MetricContract = {
  name: 'avg_basket_size',
  type: 'number',
  aggregation: 'computed',
  semanticField: null,
  format: {
    decimals: 1
  },
  description: 'Average number of items per order (total_items / order_count)'
};

// ============================================================================
// Example 7: 格式化選項範例
// ============================================================================

// Compact notation (1.5K, 2.3M)
export const compactRevenueMetric: MetricContract = {
  name: 'total_revenue_compact',
  type: 'currency',
  aggregation: 'sum',
  semanticField: 'transaction_amount',
  format: {
    decimals: 1,
    currency: 'USD',
    notation: 'compact'  // 1500000 → $1.5M
  }
};

// Different currencies
export const eurRevenueMetric: MetricContract = {
  name: 'total_revenue_eur',
  type: 'currency',
  aggregation: 'sum',
  semanticField: 'transaction_amount',
  format: {
    decimals: 2,
    currency: 'EUR'  // €
  }
};

export const jpyRevenueMetric: MetricContract = {
  name: 'total_revenue_jpy',
  type: 'currency',
  aggregation: 'sum',
  semanticField: 'transaction_amount',
  format: {
    decimals: 0,  // JPY 通常不顯示小數
    currency: 'JPY'  // ¥
  }
};

// ============================================================================
// Example 8: 組合 Metrics 為 Metric Set
// ============================================================================

// 完整的電商分析 metric set
export const ecommerceMetrics: MetricContract[] = [
  // Revenue metrics
  totalRevenueMetric,
  avgOrderValueMetric,

  // Volume metrics
  orderCountMetric,
  uniqueVisitorsMetric,
  unitsSoldMetric,

  // Efficiency metrics
  conversionRateMetric,
  revenuePerVisitorMetric,

  // Performance metrics
  returnRateMetric,
  basketSizeMetric
];

// Marketing analytics metric set
export const marketingMetrics: MetricContract[] = [
  uniqueVisitorsMetric,
  conversionRateMetric,
  costPerAcquisitionMetric,
  roasMetric,
  customerLifetimeValueMetric
];

// Retention analysis metric set
export const retentionMetrics: MetricContract[] = [
  {
    name: 'cohort_size',
    type: 'number',
    aggregation: 'count',
    semanticField: 'user_id'
  },
  {
    name: 'active_users',
    type: 'number',
    aggregation: 'computed',
    semanticField: null
  },
  retentionRateMetric
];

// ============================================================================
// Example 9: 工廠函數建立 Metrics
// ============================================================================

export function createSumMetric(
  name: string,
  semanticField: string,
  type: 'number' | 'currency' = 'number',
  options?: {
    currency?: string;
    decimals?: number;
    description?: string;
  }
): MetricContract {
  return {
    name,
    type,
    aggregation: 'sum',
    semanticField,
    format: type === 'currency'
      ? { decimals: options?.decimals ?? 2, currency: options?.currency ?? 'USD' }
      : { decimals: options?.decimals ?? 0 },
    description: options?.description
  };
}

export function createCountMetric(
  name: string,
  semanticField: string,
  description?: string
): MetricContract {
  return {
    name,
    type: 'number',
    aggregation: 'count',
    semanticField,
    description
  };
}

export function createComputedMetric(
  name: string,
  type: 'number' | 'currency' | 'percentage',
  description: string,
  formatOptions?: {
    decimals?: number;
    currency?: string;
    multiplier?: number;
  }
): MetricContract {
  return {
    name,
    type,
    aggregation: 'computed',
    semanticField: null,
    format: formatOptions,
    description
  };
}

// Usage:
const revenue = createSumMetric('total_revenue', 'transaction_amount', 'currency', {
  currency: 'USD',
  decimals: 2,
  description: 'Sum of all transactions'
});

const orders = createCountMetric('order_count', 'order_id', 'Total number of orders');

const margin = createComputedMetric(
  'profit_margin',
  'percentage',
  'Profit as percentage of revenue',
  { decimals: 2 }
);

// ============================================================================
// Example 10: Metric Validation
// ============================================================================

export function validateMetricContract(metric: MetricContract): boolean {
  // Check required fields
  if (!metric.name || !metric.type || !metric.aggregation) {
    return false;
  }

  // Computed metrics should not have semanticField
  if (metric.aggregation === 'computed' && metric.semanticField !== null) {
    console.warn(`Computed metric ${metric.name} should have semanticField: null`);
    return false;
  }

  // Non-computed metrics must have semanticField
  if (metric.aggregation !== 'computed' && !metric.semanticField) {
    console.warn(`Metric ${metric.name} must have a semanticField`);
    return false;
  }

  // Currency metrics should have format
  if (metric.type === 'currency' && !metric.format?.currency) {
    console.warn(`Currency metric ${metric.name} should specify currency in format`);
  }

  return true;
}

// ============================================================================
// Type Definitions (參考)
// ============================================================================

interface MetricContract {
  name: string;
  type: 'number' | 'currency' | 'percentage' | 'duration';
  aggregation: 'sum' | 'avg' | 'count' | 'min' | 'max' | 'computed';
  semanticField: string | null;
  format?: {
    decimals?: number;
    currency?: string;
    multiplier?: number;
    notation?: 'standard' | 'compact';
  };
  description?: string;
}

// ============================================================================
// Best Practices
// ============================================================================

/*
✅ DO:
1. 使用 semantic field names ('transaction_amount', not 'orders.amount')
2. Computed metrics 的 semanticField 設為 null
3. 提供清楚的 description
4. Currency metrics 指定 currency code (USD, EUR, etc.)
5. Percentage metrics 使用 multiplier: 100
6. 使用工廠函數減少重複程式碼

❌ DON'T:
1. 不要在 semanticField 包含 DB table names
2. 不要讓 non-computed metrics 的 semanticField 為 null
3. 不要在 computed metrics 設定 semanticField
4. 不要忘記設定適當的 decimals
5. 不要混淆 type ('currency' vs 'number')

Rationale:
- MetricContract 定義 "what to compute", not "how to compute"
- Semantic fields 讓 QueryBuilder 知道要查詢哪些資料
- Computed metrics 由 AggregationSpec.compute 處理
- 清楚的 format 讓 Formatter 知道如何顯示數值
- Type 資訊幫助 UI 選擇正確的視覺化方式
*/
