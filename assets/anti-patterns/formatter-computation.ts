/**
 * Anti-Pattern: Computation in Formatter
 *
 * 🚨 這是錯誤的實作方式,請勿模仿!
 *
 * 問題: Formatter 重新計算 metrics、做 filtering、或執行 aggregation
 */

import { IVisualizationFormatter } from '../formatters/base';

// ============================================================================
// ❌ BAD Example 1: Formatter 重新計算 Metrics
// ============================================================================

class BadChartFormatter1 implements IVisualizationFormatter<any, any> {
  format(input: { rows: any[] }) {
    const labels = [];
    const revenueData = [];

    // ❌ 不該在 Formatter 計算 revenue!
    const grouped = this.groupBy(input.rows, 'channel');

    for (const [channel, rows] of grouped) {
      labels.push(channel);

      // ❌ 重新計算總收入
      const totalRevenue = rows.reduce((sum, row) => sum + row.amount, 0);
      revenueData.push(totalRevenue);
    }

    return {
      type: 'bar',
      data: {
        labels,
        datasets: [{ label: 'Revenue', data: revenueData }]
      }
    };
  }

  private groupBy(rows: any[], field: string): Map<string, any[]> {
    // ❌ Formatter 不該做 grouping!
    const map = new Map();
    rows.forEach(row => {
      const key = row[field];
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(row);
    });
    return map;
  }

  validate() { return true; }
  getMetadata() { return { name: 'bad', supportedInputTypes: [], outputFormat: '' }; }
}

// ============================================================================
// ❌ BAD Example 2: Formatter 做資料過濾
// ============================================================================

class BadTableFormatter1 implements IVisualizationFormatter<any, any> {
  format(input: { data: any[] }) {
    // ❌ 不該在 Formatter 過濾資料!
    const filtered = input.data.filter(row => {
      return row.revenue > 1000 &&  // ❌ Business logic!
             row.channel !== 'test' &&
             row.date >= new Date('2024-01-01');
    });

    // ❌ 再重新排序
    const sorted = filtered.sort((a, b) => b.revenue - a.revenue);

    return {
      columns: ['channel', 'revenue'],
      rows: sorted
    };
  }

  validate() { return true; }
  getMetadata() { return { name: 'bad', supportedInputTypes: [], outputFormat: '' }; }
}

// ============================================================================
// ❌ BAD Example 3: Formatter 計算衍生指標
// ============================================================================

class BadFormatter2 implements IVisualizationFormatter<any, any> {
  format(input: { metrics: any[] }) {
    return input.metrics.map(row => {
      // ❌ 不該在 Formatter 計算 conversion_rate!
      const conversionRate = row.visitors > 0
        ? (row.conversions / row.visitors) * 100
        : 0;

      // ❌ 不該在 Formatter 計算 profit!
      const profit = row.revenue - row.cost;

      // ❌ 不該在 Formatter 計算 margin!
      const profitMargin = row.revenue > 0
        ? (profit / row.revenue) * 100
        : 0;

      return {
        ...row,
        conversion_rate: conversionRate,
        profit: profit,
        profit_margin: profitMargin
      };
    });
  }

  validate() { return true; }
  getMetadata() { return { name: 'bad', supportedInputTypes: [], outputFormat: '' }; }
}

// ============================================================================
// ❌ BAD Example 4: Formatter 做 Aggregation
// ============================================================================

class BadPivotFormatter implements IVisualizationFormatter<any, any> {
  format(input: { rows: any[] }) {
    // ❌ 不該在 Formatter 做 pivot aggregation!
    const pivot = {};

    input.rows.forEach(row => {
      const rowKey = row.channel;
      const colKey = row.date;

      if (!pivot[rowKey]) {
        pivot[rowKey] = {};
      }

      // ❌ 重新聚合資料
      if (!pivot[rowKey][colKey]) {
        pivot[rowKey][colKey] = {
          revenue: 0,
          orders: 0
        };
      }

      pivot[rowKey][colKey].revenue += row.amount;
      pivot[rowKey][colKey].orders += 1;
    });

    return pivot;
  }

  validate() { return true; }
  getMetadata() { return { name: 'bad', supportedInputTypes: [], outputFormat: '' }; }
}

// ============================================================================
// ❌ BAD Example 5: Formatter 包含 Business Rules
// ============================================================================

class BadFormatter3 implements IVisualizationFormatter<any, any> {
  format(input: { data: any[] }) {
    return input.data.map(row => {
      // ❌ Business rules 不該在 Formatter!
      let performanceTier;
      if (row.conversion_rate > 10) {
        performanceTier = 'Excellent';
      } else if (row.conversion_rate > 5) {
        performanceTier = 'Good';
      } else if (row.conversion_rate > 2) {
        performanceTier = 'Average';
      } else {
        performanceTier = 'Poor';
      }

      // ❌ 計算 score
      const score = this.calculatePerformanceScore(row);

      return {
        ...row,
        performance_tier: performanceTier,
        score: score
      };
    });
  }

  private calculatePerformanceScore(row: any): number {
    // ❌ Complex business logic in formatter!
    return (row.conversion_rate * 0.4) +
           (row.revenue / 1000 * 0.3) +
           (row.customer_satisfaction * 0.3);
  }

  validate() { return true; }
  getMetadata() { return { name: 'bad', supportedInputTypes: [], outputFormat: '' }; }
}

// ============================================================================
// 為何有害?
// ============================================================================

/*
1. **重複的 Business Logic**
   - Aggregation 計算一次,Formatter 又計算一次
   - 兩邊邏輯可能不一致
   - 維護困難

2. **Formatter 不該有 Business Logic**
   - Formatter 是 View Layer
   - Business logic 應該在 Domain Layer (AggregationSpec)

3. **無法重用計算結果**
   - 如果用不同 formatter,需要重新計算
   - 浪費運算資源

4. **測試困難**
   - 需要測試 Formatter 的計算邏輯
   - Formatter 應該只測試格式轉換

5. **違反單一職責原則**
   - Formatter 的職責是 "格式化",不是 "計算"

6. **可能導致資料不一致**
   - 如果 Formatter 的計算邏輯與 Aggregation 不同
   - 使用者看到的數字可能錯誤
*/

// ============================================================================
// ✅ CORRECT Approach
// ============================================================================

// ✅ GOOD: Formatter 只做資料重組

interface FormatterInput {
  dimensions: Record<string, any>[];  // Dimension values
  metrics: Record<string, number>[];  // ✅ 已經計算完成的 metrics
}

class GoodChartFormatter implements IVisualizationFormatter<FormatterInput, any> {
  format(input: FormatterInput) {
    // ✅ GOOD: 只做資料重組,不做計算
    const labels = input.dimensions.map(d => this.formatDimensionLabel(d));

    // ✅ GOOD: 直接使用已計算的 metric values
    const datasets = this.buildDatasets(input.metrics);

    return {
      type: 'bar',
      data: { labels, datasets },
      options: this.buildOptions()
    };
  }

  private buildDatasets(metrics: Record<string, number>[]) {
    // ✅ GOOD: 只重組,不計算
    const metricNames = Object.keys(metrics[0] || {});

    return metricNames.map(name => ({
      label: this.formatLabel(name),
      data: metrics.map(m => m[name])  // ✅ 直接使用已計算的值
    }));
  }

  private formatDimensionLabel(dimension: Record<string, any>): string {
    // ✅ GOOD: 只做格式化
    if (dimension.date) {
      return this.formatDate(dimension.date);
    }
    return String(dimension.channel || dimension.region || 'Unknown');
  }

  private formatDate(date: Date | string): string {
    const d = typeof date === 'string' ? new Date(date) : date;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  private formatLabel(metricName: string): string {
    return metricName.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  }

  private buildOptions() {
    return {
      responsive: true,
      plugins: { legend: { position: 'top' } }
    };
  }

  validate(input: FormatterInput): boolean {
    return Array.isArray(input.dimensions) && Array.isArray(input.metrics);
  }

  getMetadata() {
    return {
      name: 'ChartFormatter',
      supportedInputTypes: ['bar', 'line', 'pie'],
      outputFormat: 'ChartConfig'
    };
  }
}

// ============================================================================
// ✅ CORRECT: Table Totals (唯一允許的計算)
// ============================================================================

class GoodTableFormatter implements IVisualizationFormatter<FormatterInput, any> {
  format(input: FormatterInput) {
    const columns = this.buildColumns(input);
    const rows = this.buildRows(input);

    // ✅ ALLOWED: Table totals 是 presentation logic
    // 這是唯一允許的計算,因為是 UI 層級的需求
    const totals = this.calculateTotals(input.metrics);

    return { columns, rows, totals };
  }

  private buildRows(input: FormatterInput) {
    // ✅ GOOD: 直接組合 dimensions + metrics
    return input.dimensions.map((dimension, index) => ({
      ...dimension,
      ...input.metrics[index]
    }));
  }

  private calculateTotals(metrics: Record<string, number>[]) {
    // ✅ ALLOWED: 這是唯一允許的計算
    // 因為 "table total row" 是 presentation-level 的概念
    const totals: Record<string, number> = {};
    const metricKeys = Object.keys(metrics[0] || {});

    metricKeys.forEach(key => {
      totals[key] = metrics.reduce((sum, m) => sum + (m[key] || 0), 0);
    });

    return totals;
  }

  private buildColumns(input: FormatterInput) {
    // ✅ GOOD: 只定義 column structure
    const dimensionKeys = Object.keys(input.dimensions[0] || {});
    const metricKeys = Object.keys(input.metrics[0] || {});

    return [
      ...dimensionKeys.map(key => ({ key, label: this.formatLabel(key), type: 'dimension' })),
      ...metricKeys.map(key => ({ key, label: this.formatLabel(key), type: 'metric' }))
    ];
  }

  private formatLabel(key: string): string {
    return key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  }

  validate(input: FormatterInput): boolean {
    return Array.isArray(input.dimensions) && Array.isArray(input.metrics);
  }

  getMetadata() {
    return {
      name: 'TableFormatter',
      supportedInputTypes: ['table'],
      outputFormat: 'TableConfig'
    };
  }
}

// ============================================================================
// ✅ CORRECT Architecture: Where Computation Happens
// ============================================================================

/*
正確的資料流:

1. **Endpoint Layer**
   - 接收 HTTP request
   - 建立 DimensionSpec

2. **Service Layer**
   - 取得 AggregationSpec
   - 呼叫 QueryBuilder 生成 SQL
   - 執行 query,取得 raw rows

3. **Domain Layer (AggregationSpec.compute)**
   - ✅ 所有 metric 計算在這裡!
   - ✅ 計算 conversion_rate, profit_margin, etc.
   - ✅ 應用 business rules
   - 輸出: aggregated data with all metrics computed

4. **Formatter (View Layer)**
   - ✅ 只接收已計算完成的 metrics
   - ✅ 只做資料重組和格式化
   - ✅ 不做任何 business logic
   - 輸出: visualization-specific format

Key Point:
- 計算 = Domain Layer (AggregationSpec)
- 格式化 = View Layer (Formatter)
- 清楚的職責分離
*/

// ============================================================================
// ✅ Example: Complete Flow
// ============================================================================

// Step 1: AggregationSpec 定義並計算所有 metrics
const aggregationSpec = {
  name: 'conversion-analysis',
  metrics: [
    { name: 'visitors', type: 'number', aggregation: 'count', semanticField: 'visitor_id' },
    { name: 'conversions', type: 'number', aggregation: 'count', semanticField: 'conversion_id' },
    { name: 'conversion_rate', type: 'percentage', aggregation: 'computed', semanticField: null }
  ],

  // ✅ GOOD: 所有計算在這裡
  compute: (rows) => {
    const grouped = groupBy(rows, 'groupKey');

    return Array.from(grouped.entries()).map(([key, groupRows]) => {
      const visitors = countUnique(groupRows, 'visitor_id');
      const conversions = countUnique(groupRows, 'conversion_id');

      return {
        dimension: { channel: key },
        metrics: {
          visitors,
          conversions,
          conversion_rate: visitors > 0 ? (conversions / visitors) * 100 : 0  // ✅ 計算在這裡
        }
      };
    });
  }
};

// Step 2: Service 執行 aggregation
const aggregatedData = {
  dimensions: [
    { channel: 'organic' },
    { channel: 'paid' }
  ],
  metrics: [
    { visitors: 1000, conversions: 50, conversion_rate: 5.0 },   // ✅ 已計算
    { visitors: 2000, conversions: 150, conversion_rate: 7.5 }   // ✅ 已計算
  ]
};

// Step 3: Formatter 只做格式轉換
const formatter = new GoodChartFormatter();
const chartConfig = formatter.format(aggregatedData);

// Result:
// {
//   type: 'bar',
//   data: {
//     labels: ['organic', 'paid'],
//     datasets: [
//       { label: 'Visitors', data: [1000, 2000] },           // ✅ 直接使用
//       { label: 'Conversions', data: [50, 150] },           // ✅ 直接使用
//       { label: 'Conversion Rate', data: [5.0, 7.5] }       // ✅ 直接使用,不重新計算
//     ]
//   }
// }

// ============================================================================
// Summary
// ============================================================================

/*
🚨 Never do this in Formatter:
- ❌ 重新計算 metrics (revenue, conversion_rate, etc.)
- ❌ 過濾資料 (filter, where)
- ❌ 聚合資料 (groupBy, sum, avg)
- ❌ 應用 business rules (performance tiers, scoring)
- ❌ 衍生新的 metrics

✅ Always do this in Formatter:
- ✅ 重組資料結構 (array → nested object)
- ✅ 格式化顯示 (date format, number precision)
- ✅ 加上 visualization metadata (chart type, colors)
- ✅ 計算 presentation-level totals (table row totals)
- ✅ 直接使用已計算的 metric values

Exception:
- Table totals 是唯一允許的計算,因為它是 presentation logic

Rationale:
- Formatter 是 View Layer,應該保持簡單
- 所有 business logic 在 Domain Layer (AggregationSpec)
- 避免重複計算和邏輯不一致
- 易於測試和維護
- 清楚的職責分離
*/

// Helper functions
function groupBy<T>(arr: T[], key: string): Map<string, T[]> {
  return arr.reduce((map, item) => {
    const k = item[key];
    if (!map.has(k)) map.set(k, []);
    map.get(k)!.push(item);
    return map;
  }, new Map());
}

function countUnique(arr: any[], field: string): number {
  return new Set(arr.map(item => item[field])).size;
}
