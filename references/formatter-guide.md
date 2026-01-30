# Visualization Formatter 指南

這份文件詳細說明 Formatter 的職責邊界、設計原則和實作指南。

---

## Overview

Formatter 是 **View Layer** 的一部分,負責將已計算完成的 aggregated data 轉換為特定的視覺化格式。

### 核心原則

**Formatter 的唯一職責: Data Reshaping**
- ✅ 重組資料結構 (array → nested object)
- ✅ 格式化數值顯示 (precision, currency symbol)
- ✅ 加上視覺化 metadata (chart type, axis labels)
- ❌ **不做任何計算**
- ❌ **不過濾資料**
- ❌ **不聚合資料**

### 資料流

```
AggregationSpec.compute()
        ↓
  Aggregated Data (metrics 已計算完成)
        ↓
  Formatter.format()
        ↓
  Visualization-Specific Format (chart config, table rows, etc.)
        ↓
  HTTP Response
```

**關鍵點**: Formatter 接收的資料已經是最終的 metric 值,不應該重新計算。

---

## Interface Definition

### Base Formatter Interface

```typescript
interface IVisualizationFormatter<TInput, TOutput> {
  // 主要方法: 轉換資料格式
  format(data: TInput, options?: FormatOptions): TOutput;

  // 驗證輸入資料
  validate(data: TInput): boolean;

  // 取得 formatter metadata
  getMetadata(): FormatterMetadata;
}

interface FormatOptions {
  // 圖表類型 (如適用)
  chartType?: string;

  // 數值格式選項
  numberFormat?: NumberFormatOptions;

  // 其他視覺化選項
  visualOptions?: Record<string, any>;
}

interface NumberFormatOptions {
  decimals?: number;
  currency?: string;
  locale?: string;
  notation?: 'standard' | 'compact';
}

interface FormatterMetadata {
  name: string;
  supportedInputTypes: string[];
  outputFormat: string;
}
```

---

## Chart Formatter

Chart Formatter 將 aggregated data 轉為圖表庫 (如 Chart.js, ECharts) 的 config。

### Implementation

```typescript
interface ChartFormatterInput {
  dimensions: Record<string, any>[];  // Dimension values
  metrics: Record<string, number>[];  // Metric values (已計算完成)
}

interface ChartConfig {
  type: 'bar' | 'line' | 'pie' | 'area';
  data: {
    labels: string[];
    datasets: ChartDataset[];
  };
  options: ChartOptions;
}

interface ChartDataset {
  label: string;
  data: number[];
  backgroundColor?: string;
  borderColor?: string;
}

class ChartFormatter implements IVisualizationFormatter<ChartFormatterInput, ChartConfig> {
  format(input: ChartFormatterInput, options?: FormatOptions): ChartConfig {
    const chartType = options?.chartType || 'bar';

    switch (chartType) {
      case 'bar':
        return this.formatBarChart(input, options);
      case 'line':
        return this.formatLineChart(input, options);
      case 'pie':
        return this.formatPieChart(input, options);
      default:
        throw new Error(`Unsupported chart type: ${chartType}`);
    }
  }

  private formatBarChart(
    input: ChartFormatterInput,
    options?: FormatOptions
  ): ChartConfig {
    // ✅ GOOD: 只做資料重組
    const labels = input.dimensions.map(d => this.formatDimensionLabel(d));
    const datasets = this.buildDatasets(input.metrics, options);

    return {
      type: 'bar',
      data: { labels, datasets },
      options: this.buildChartOptions('bar', options)
    };
  }

  private buildDatasets(
    metrics: Record<string, number>[],
    options?: FormatOptions
  ): ChartDataset[] {
    // 假設 metrics 有多個指標
    const metricNames = Object.keys(metrics[0] || {});

    return metricNames.map((metricName, index) => ({
      label: this.formatMetricLabel(metricName),
      data: metrics.map(m => m[metricName]),  // ✅ 直接使用已計算的值
      backgroundColor: this.getColor(index),
      borderColor: this.getBorderColor(index)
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

  private formatMetricLabel(metricName: string): string {
    // Convert snake_case to Title Case
    return metricName
      .split('_')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  }

  // Color utilities
  private getColor(index: number): string {
    const colors = [
      'rgba(54, 162, 235, 0.8)',
      'rgba(255, 99, 132, 0.8)',
      'rgba(75, 192, 192, 0.8)',
      'rgba(255, 206, 86, 0.8)',
    ];
    return colors[index % colors.length];
  }

  private getBorderColor(index: number): string {
    return this.getColor(index).replace('0.8', '1');
  }

  private buildChartOptions(
    chartType: string,
    options?: FormatOptions
  ): ChartOptions {
    return {
      responsive: true,
      plugins: {
        legend: { position: 'top' },
        title: { display: false }
      },
      scales: chartType !== 'pie' ? {
        y: { beginAtZero: true }
      } : undefined
    };
  }

  validate(input: ChartFormatterInput): boolean {
    return (
      Array.isArray(input.dimensions) &&
      Array.isArray(input.metrics) &&
      input.dimensions.length === input.metrics.length
    );
  }

  getMetadata(): FormatterMetadata {
    return {
      name: 'ChartFormatter',
      supportedInputTypes: ['bar', 'line', 'pie', 'area'],
      outputFormat: 'ChartConfig'
    };
  }
}
```

### Usage Example

```typescript
// Aggregated data (已由 AggregationSpec 計算完成)
const aggregatedData = {
  dimensions: [
    { channel: 'organic', date: '2024-01-01' },
    { channel: 'paid', date: '2024-01-01' },
    { channel: 'organic', date: '2024-01-02' }
  ],
  metrics: [
    { total_revenue: 1500, order_count: 20 },
    { total_revenue: 2300, order_count: 35 },
    { total_revenue: 1800, order_count: 25 }
  ]
};

const formatter = new ChartFormatter();
const chartConfig = formatter.format(aggregatedData, {
  chartType: 'bar',
  numberFormat: { decimals: 2, currency: 'USD' }
});

console.log(chartConfig);
// {
//   type: 'bar',
//   data: {
//     labels: ['organic (Jan 1)', 'paid (Jan 1)', 'organic (Jan 2)'],
//     datasets: [
//       {
//         label: 'Total Revenue',
//         data: [1500, 2300, 1800],
//         backgroundColor: 'rgba(54, 162, 235, 0.8)',
//       },
//       {
//         label: 'Order Count',
//         data: [20, 35, 25],
//         backgroundColor: 'rgba(255, 99, 132, 0.8)',
//       }
//     ]
//   },
//   options: { ... }
// }
```

---

## Table Formatter

Table Formatter 將 aggregated data 轉為表格格式。

### Implementation

```typescript
interface TableFormatterInput {
  dimensions: Record<string, any>[];
  metrics: Record<string, number>[];
  metricDefinitions?: MetricContract[];  // 用於格式化
}

interface TableConfig {
  columns: TableColumn[];
  rows: TableRow[];
  totals?: Record<string, number>;
}

interface TableColumn {
  key: string;
  label: string;
  type: 'dimension' | 'metric';
  format?: NumberFormatOptions;
}

interface TableRow {
  [key: string]: string | number;
}

class TableFormatter implements IVisualizationFormatter<TableFormatterInput, TableConfig> {
  format(input: TableFormatterInput, options?: FormatOptions): TableConfig {
    const columns = this.buildColumns(input);
    const rows = this.buildRows(input, options);
    const totals = this.buildTotals(input, options);

    return { columns, rows, totals };
  }

  private buildColumns(input: TableFormatterInput): TableColumn[] {
    const columns: TableColumn[] = [];

    // Dimension columns
    if (input.dimensions.length > 0) {
      const dimensionKeys = Object.keys(input.dimensions[0]);
      dimensionKeys.forEach(key => {
        columns.push({
          key,
          label: this.formatLabel(key),
          type: 'dimension'
        });
      });
    }

    // Metric columns
    if (input.metrics.length > 0) {
      const metricKeys = Object.keys(input.metrics[0]);
      metricKeys.forEach(key => {
        const definition = input.metricDefinitions?.find(m => m.name === key);
        columns.push({
          key,
          label: this.formatLabel(key),
          type: 'metric',
          format: definition?.format
        });
      });
    }

    return columns;
  }

  private buildRows(
    input: TableFormatterInput,
    options?: FormatOptions
  ): TableRow[] {
    // ✅ GOOD: 直接組合 dimensions + metrics
    return input.dimensions.map((dimension, index) => {
      const metric = input.metrics[index];
      return { ...dimension, ...metric };
    });
  }

  private buildTotals(
    input: TableFormatterInput,
    options?: FormatOptions
  ): Record<string, number> | undefined {
    if (input.metrics.length === 0) return undefined;

    const totals: Record<string, number> = {};
    const metricKeys = Object.keys(input.metrics[0]);

    metricKeys.forEach(key => {
      // ✅ GOOD: 計算 total (這是唯一允許的計算,因為是 presentation logic)
      totals[key] = input.metrics.reduce((sum, m) => sum + (m[key] || 0), 0);
    });

    return totals;
  }

  private formatLabel(key: string): string {
    return key
      .split('_')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  }

  validate(input: TableFormatterInput): boolean {
    return (
      Array.isArray(input.dimensions) &&
      Array.isArray(input.metrics) &&
      input.dimensions.length === input.metrics.length
    );
  }

  getMetadata(): FormatterMetadata {
    return {
      name: 'TableFormatter',
      supportedInputTypes: ['table'],
      outputFormat: 'TableConfig'
    };
  }
}
```

### Usage Example

```typescript
const aggregatedData = {
  dimensions: [
    { channel: 'organic' },
    { channel: 'paid' }
  ],
  metrics: [
    { total_revenue: 5000, order_count: 50 },
    { total_revenue: 8000, order_count: 80 }
  ],
  metricDefinitions: [
    { name: 'total_revenue', type: 'currency', format: { currency: 'USD', decimals: 2 } },
    { name: 'order_count', type: 'number' }
  ]
};

const formatter = new TableFormatter();
const tableConfig = formatter.format(aggregatedData);

console.log(tableConfig);
// {
//   columns: [
//     { key: 'channel', label: 'Channel', type: 'dimension' },
//     { key: 'total_revenue', label: 'Total Revenue', type: 'metric', format: { currency: 'USD' } },
//     { key: 'order_count', label: 'Order Count', type: 'metric' }
//   ],
//   rows: [
//     { channel: 'organic', total_revenue: 5000, order_count: 50 },
//     { channel: 'paid', total_revenue: 8000, order_count: 80 }
//   ],
//   totals: {
//     total_revenue: 13000,
//     order_count: 130
//   }
// }
```

---

## Pivot Table Formatter

Pivot Table 將多維度資料轉為樞紐分析表格式。

### Implementation

```typescript
interface PivotFormatterInput {
  dimensions: Record<string, any>[];
  metrics: Record<string, number>[];
  pivotConfig: PivotConfig;
}

interface PivotConfig {
  rows: string[];      // Row dimensions
  columns: string[];   // Column dimensions
  values: string[];    // Metrics to display
}

interface PivotTableConfig {
  rowHeaders: string[][];
  columnHeaders: string[][];
  data: number[][];
  rowTotals?: number[];
  columnTotals?: number[];
  grandTotal?: number;
}

class PivotFormatter implements IVisualizationFormatter<PivotFormatterInput, PivotTableConfig> {
  format(input: PivotFormatterInput, options?: FormatOptions): PivotTableConfig {
    // ✅ GOOD: 重組資料為 pivot 結構
    const pivotMap = this.buildPivotMap(input);
    const rowHeaders = this.extractRowHeaders(input, pivotMap);
    const columnHeaders = this.extractColumnHeaders(input, pivotMap);
    const data = this.buildDataMatrix(pivotMap, rowHeaders, columnHeaders, input.pivotConfig);

    return {
      rowHeaders,
      columnHeaders,
      data,
      rowTotals: this.calculateRowTotals(data),
      columnTotals: this.calculateColumnTotals(data),
      grandTotal: this.calculateGrandTotal(data)
    };
  }

  private buildPivotMap(input: PivotFormatterInput): Map<string, Map<string, number>> {
    const map = new Map<string, Map<string, number>>();

    input.dimensions.forEach((dimension, index) => {
      const rowKey = this.buildKey(dimension, input.pivotConfig.rows);
      const colKey = this.buildKey(dimension, input.pivotConfig.columns);

      if (!map.has(rowKey)) {
        map.set(rowKey, new Map());
      }

      // ✅ GOOD: 直接使用已計算的 metric value
      const metricValue = input.metrics[index][input.pivotConfig.values[0]];
      map.get(rowKey)!.set(colKey, metricValue);
    });

    return map;
  }

  private buildKey(dimension: Record<string, any>, keys: string[]): string {
    return keys.map(k => dimension[k] || '').join('|');
  }

  private extractRowHeaders(
    input: PivotFormatterInput,
    pivotMap: Map<string, Map<string, number>>
  ): string[][] {
    // Extract unique row combinations
    const rowKeys = Array.from(pivotMap.keys());
    return rowKeys.map(key => key.split('|'));
  }

  private extractColumnHeaders(
    input: PivotFormatterInput,
    pivotMap: Map<string, Map<string, number>>
  ): string[][] {
    // Extract unique column combinations
    const colKeysSet = new Set<string>();
    pivotMap.forEach(colMap => {
      colMap.forEach((_, colKey) => colKeysSet.add(colKey));
    });

    return Array.from(colKeysSet).map(key => key.split('|'));
  }

  private buildDataMatrix(
    pivotMap: Map<string, Map<string, number>>,
    rowHeaders: string[][],
    columnHeaders: string[][],
    config: PivotConfig
  ): number[][] {
    const matrix: number[][] = [];

    rowHeaders.forEach(rowHeader => {
      const rowKey = rowHeader.join('|');
      const row: number[] = [];

      columnHeaders.forEach(colHeader => {
        const colKey = colHeader.join('|');
        const value = pivotMap.get(rowKey)?.get(colKey) || 0;
        row.push(value);
      });

      matrix.push(row);
    });

    return matrix;
  }

  private calculateRowTotals(data: number[][]): number[] {
    // ✅ GOOD: 這是 presentation logic, 允許的計算
    return data.map(row => row.reduce((sum, val) => sum + val, 0));
  }

  private calculateColumnTotals(data: number[][]): number[] {
    if (data.length === 0) return [];
    const totals = new Array(data[0].length).fill(0);

    data.forEach(row => {
      row.forEach((val, colIndex) => {
        totals[colIndex] += val;
      });
    });

    return totals;
  }

  private calculateGrandTotal(data: number[][]): number {
    return data.reduce((total, row) =>
      total + row.reduce((sum, val) => sum + val, 0), 0
    );
  }

  validate(input: PivotFormatterInput): boolean {
    return (
      Array.isArray(input.dimensions) &&
      Array.isArray(input.metrics) &&
      input.pivotConfig?.rows?.length > 0 &&
      input.pivotConfig?.values?.length > 0
    );
  }

  getMetadata(): FormatterMetadata {
    return {
      name: 'PivotFormatter',
      supportedInputTypes: ['pivot'],
      outputFormat: 'PivotTableConfig'
    };
  }
}
```

---

## Anti-Patterns

### 🚨 Anti-Pattern: Formatter 重新計算 Metrics

```typescript
// ❌ BAD: Formatter 重新計算 revenue
class BadChartFormatter {
  format(input: { rows: any[] }) {
    const labels = [];
    const revenueData = [];

    // ❌ 不該在這裡計算 revenue!
    const grouped = groupBy(input.rows, 'channel');
    for (const [channel, rows] of grouped) {
      labels.push(channel);
      revenueData.push(rows.reduce((sum, row) => sum + row.amount, 0));  // ❌ NO!
    }

    return { labels, datasets: [{ data: revenueData }] };
  }
}

// ✅ GOOD: Formatter 只重組已計算的資料
class GoodChartFormatter {
  format(input: { dimensions: any[]; metrics: any[] }) {
    // ✅ metrics 已經包含計算完成的 revenue
    const labels = input.dimensions.map(d => d.channel);
    const revenueData = input.metrics.map(m => m.total_revenue);  // ✅ 直接使用

    return { labels, datasets: [{ data: revenueData }] };
  }
}
```

### 🚨 Anti-Pattern: Formatter 做資料過濾

```typescript
// ❌ BAD: Formatter 過濾資料
class BadTableFormatter {
  format(input: { data: any[] }) {
    // ❌ 不該在這裡過濾!
    const filtered = input.data.filter(row => row.revenue > 100);

    return { rows: filtered };
  }
}

// ✅ GOOD: 過濾在 Service Layer 或 QueryBuilder 完成
class GoodTableFormatter {
  format(input: { data: any[] }) {
    // ✅ 假設 input.data 已經是過濾後的資料
    return { rows: input.data };
  }
}
```

### 🚨 Anti-Pattern: Formatter 包含 Business Logic

```typescript
// ❌ BAD: Formatter 判斷 business rules
class BadFormatter {
  format(input: { metrics: any[] }) {
    return input.metrics.map(m => ({
      ...m,
      // ❌ 不該在 formatter 判斷 performance tier!
      performance_tier: m.conversion_rate > 5 ? 'High' : 'Low'
    }));
  }
}

// ✅ GOOD: Business logic 在 AggregationSpec
const aggregationSpec: AggregationSpec = {
  compute: (rows) => {
    return rows.map(row => ({
      conversion_rate: calculateConversionRate(row),
      // ✅ Business logic 在這裡
      performance_tier: row.conversion_rate > 5 ? 'High' : 'Low'
    }));
  }
};
```

---

## Best Practices

### 1. 保持 Formatter 純粹

Formatter 應該是 **pure function**:
- 相同輸入 → 相同輸出
- 無 side effects
- 不依賴外部狀態

```typescript
// ✅ GOOD: Pure function
class GoodFormatter {
  format(input: Data): Output {
    return this.transform(input);  // Deterministic
  }
}

// ❌ BAD: 依賴外部狀態
class BadFormatter {
  private cache = new Map();  // ❌ Stateful

  format(input: Data): Output {
    if (this.cache.has(input.id)) {  // ❌ Side effect
      return this.cache.get(input.id);
    }
    // ...
  }
}
```

### 2. 使用 Type Guards

確保輸入資料格式正確:

```typescript
class SafeFormatter {
  format(input: unknown): ChartConfig {
    if (!this.validate(input)) {
      throw new Error('Invalid input format');
    }

    // TypeScript 現在知道 input 符合預期格式
    return this.transformData(input as ChartFormatterInput);
  }

  private validate(input: unknown): input is ChartFormatterInput {
    return (
      typeof input === 'object' &&
      input !== null &&
      'dimensions' in input &&
      'metrics' in input &&
      Array.isArray((input as any).dimensions) &&
      Array.isArray((input as any).metrics)
    );
  }
}
```

### 3. 分離格式化邏輯

將數值格式化邏輯提取為可重用的 utilities:

```typescript
// Utility functions
function formatCurrency(value: number, currency: string = 'USD'): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency
  }).format(value);
}

function formatPercentage(value: number, decimals: number = 2): string {
  return `${value.toFixed(decimals)}%`;
}

function formatNumber(value: number, options?: NumberFormatOptions): string {
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: options?.decimals,
    maximumFractionDigits: options?.decimals,
    notation: options?.notation
  }).format(value);
}

// 在 Formatter 中使用
class TableFormatter {
  private formatMetricValue(value: number, metric: MetricContract): string {
    switch (metric.type) {
      case 'currency':
        return formatCurrency(value, metric.format?.currency);
      case 'percentage':
        return formatPercentage(value, metric.format?.decimals);
      default:
        return formatNumber(value, metric.format);
    }
  }
}
```

### 4. 處理 Edge Cases

```typescript
class RobustFormatter {
  format(input: ChartFormatterInput): ChartConfig {
    // Handle empty data
    if (input.dimensions.length === 0) {
      return this.createEmptyChart();
    }

    // Handle missing metrics
    const safeMetrics = input.metrics.map(m =>
      this.fillMissingMetrics(m, input.metricDefinitions)
    );

    return this.buildChart(input.dimensions, safeMetrics);
  }

  private createEmptyChart(): ChartConfig {
    return {
      type: 'bar',
      data: { labels: [], datasets: [] },
      options: {}
    };
  }

  private fillMissingMetrics(
    metric: Record<string, number>,
    definitions: MetricContract[]
  ): Record<string, number> {
    const filled = { ...metric };

    definitions.forEach(def => {
      if (!(def.name in filled)) {
        filled[def.name] = 0;  // Default value
      }
    });

    return filled;
  }
}
```

---

## Testing Strategy

### Unit Tests for Formatters

```typescript
describe('ChartFormatter', () => {
  const formatter = new ChartFormatter();

  it('should format bar chart correctly', () => {
    const input = {
      dimensions: [{ channel: 'organic' }, { channel: 'paid' }],
      metrics: [{ revenue: 100 }, { revenue: 200 }]
    };

    const result = formatter.format(input, { chartType: 'bar' });

    expect(result.type).toBe('bar');
    expect(result.data.labels).toEqual(['organic', 'paid']);
    expect(result.data.datasets[0].data).toEqual([100, 200]);
  });

  it('should handle empty data', () => {
    const input = { dimensions: [], metrics: [] };
    const result = formatter.format(input);

    expect(result.data.labels).toEqual([]);
    expect(result.data.datasets).toEqual([]);
  });

  it('should not re-calculate metrics', () => {
    const input = {
      dimensions: [{ channel: 'organic' }],
      metrics: [{ revenue: 999 }]  // 特定值
    };

    const result = formatter.format(input);

    // ✅ 確保 formatter 沒有重新計算,直接使用輸入值
    expect(result.data.datasets[0].data[0]).toBe(999);
  });
});
```

---

## Summary

Formatter 的職責邊界:

**✅ Formatter 該做的**
- 重組資料結構
- 格式化數值顯示
- 加上視覺化 metadata
- 處理 edge cases (empty data, missing values)

**❌ Formatter 不該做的**
- 重新計算 metrics
- 過濾或聚合資料
- 執行 business rules
- 依賴外部狀態

**關鍵原則**
- Formatter 是 pure function
- 輸入的 metrics 已經是最終值
- 唯一允許的計算是 presentation logic (如 table totals)
- 保持簡單、可測試、可重用

遵循這些原則,Formatter 將保持清晰的職責邊界,易於維護和測試。
