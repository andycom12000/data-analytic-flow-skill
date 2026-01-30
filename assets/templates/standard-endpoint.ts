/**
 * Standard Endpoint Template
 *
 * 這是一個標準的數據分析 endpoint 實作範例,
 * 遵循完整的 8-step pipeline。
 */

import { Request, Response } from 'express';
import { DimensionSpec, AggregationSpec } from '../domain/models';
import { AnalyticsService } from '../services/analytics-service';
import { ChartFormatter } from '../formatters/chart-formatter';

// ============================================================================
// Step 1: Define Request DTO
// ============================================================================

interface RevenueByChannelRequest {
  // Date range
  startDate: string;  // ISO 8601 format
  endDate: string;

  // Dimensions
  groupBy: string;    // Comma-separated: 'channel', 'date', etc.
  timeGrain?: 'hour' | 'day' | 'week' | 'month';

  // Filters (optional)
  channels?: string[];  // Filter specific channels
  minRevenue?: number;

  // Output format
  format?: 'chart' | 'table' | 'raw';
  chartType?: 'bar' | 'line' | 'pie';
}

// ============================================================================
// Step 2: Request Validation
// ============================================================================

function validateRequest(req: Request): RevenueByChannelRequest {
  const { startDate, endDate, groupBy } = req.query;

  // Check required fields
  if (!startDate || !endDate || !groupBy) {
    throw new Error('Missing required parameters: startDate, endDate, groupBy');
  }

  // Validate date format
  const start = new Date(startDate as string);
  const end = new Date(endDate as string);

  if (isNaN(start.getTime()) || isNaN(end.getTime())) {
    throw new Error('Invalid date format. Use ISO 8601 (YYYY-MM-DD)');
  }

  if (start > end) {
    throw new Error('startDate must be before endDate');
  }

  // Validate groupBy
  const validDimensions = ['channel', 'date', 'region', 'product_category'];
  const dimensions = (groupBy as string).split(',');

  for (const dim of dimensions) {
    if (!validDimensions.includes(dim)) {
      throw new Error(`Invalid dimension: ${dim}`);
    }
  }

  return {
    startDate: startDate as string,
    endDate: endDate as string,
    groupBy: groupBy as string,
    timeGrain: req.query.timeGrain as any,
    channels: req.query.channels ? (req.query.channels as string).split(',') : undefined,
    minRevenue: req.query.minRevenue ? Number(req.query.minRevenue) : undefined,
    format: (req.query.format as any) || 'chart',
    chartType: (req.query.chartType as any) || 'bar'
  };
}

// ============================================================================
// Step 3: Build DimensionSpec (Semantic)
// ============================================================================

function buildDimensionSpec(dto: RevenueByChannelRequest): DimensionSpec {
  // ✅ GOOD: 使用語意化名稱,不包含 DB schema
  const dimensionSpec: DimensionSpec = {
    dimensions: dto.groupBy.split(',').map(d => d.trim()),

    timeGrain: dto.timeGrain,

    dateRange: {
      start: new Date(dto.startDate),
      end: new Date(dto.endDate)
    },

    filters: {}
  };

  // Add optional filters
  if (dto.channels) {
    dimensionSpec.filters!.channel = dto.channels;
  }

  if (dto.minRevenue) {
    dimensionSpec.filters!.minRevenue = dto.minRevenue;
  }

  return dimensionSpec;
}

// ============================================================================
// Step 4: Resolve AggregationSpec
// ============================================================================

function resolveAggregationSpec(): AggregationSpec {
  // ✅ GOOD: 從 Registry 取得預定義的 Aggregation
  // 在實際應用中,這會從 AggregationRegistry 取得
  const aggregationSpec: AggregationSpec = {
    name: 'revenue-by-channel',

    metrics: [
      {
        name: 'total_revenue',
        type: 'currency',
        aggregation: 'sum',
        semanticField: 'transaction_amount',  // ✅ Semantic field, not DB column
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

    // ✅ GOOD: Pure function, no SQL, no DB access
    compute: (rows) => {
      const grouped = new Map<string, any[]>();

      // Group by dimension key
      rows.forEach(row => {
        const key = row.groupKey || 'default';
        if (!grouped.has(key)) {
          grouped.set(key, []);
        }
        grouped.get(key)!.push(row);
      });

      // Compute metrics for each group
      return Array.from(grouped.entries()).map(([key, groupRows]) => ({
        dimension: key,
        metrics: {
          total_revenue: groupRows.reduce((sum, row) => sum + (row.amount || 0), 0),
          order_count: groupRows.length,
          avg_order_value: groupRows.length > 0
            ? groupRows.reduce((sum, row) => sum + (row.amount || 0), 0) / groupRows.length
            : 0
        }
      }));
    }
  };

  return aggregationSpec;
}

// ============================================================================
// Step 5-6: Execute Query & Aggregate (delegated to Service)
// ============================================================================

// This is handled by AnalyticsService:
// - Service calls QueryBuilder to build SQL
// - Service calls Repository to execute query
// - Service calls AggregationSpec.compute to aggregate results

// ============================================================================
// Step 7: Format Visualization
// ============================================================================

function formatResult(
  aggregatedData: any,
  format: string,
  chartType?: string
) {
  if (format === 'raw') {
    // Return raw aggregated data
    return aggregatedData;
  }

  if (format === 'chart') {
    // ✅ GOOD: Formatter 只做資料重組,不重新計算
    const chartFormatter = new ChartFormatter();
    return chartFormatter.format(aggregatedData, { chartType });
  }

  if (format === 'table') {
    // Use TableFormatter
    // const tableFormatter = new TableFormatter();
    // return tableFormatter.format(aggregatedData);
  }

  throw new Error(`Unsupported format: ${format}`);
}

// ============================================================================
// Step 8: Endpoint Handler (Orchestration)
// ============================================================================

export async function getRevenueByChannel(
  req: Request,
  res: Response
): Promise<void> {
  try {
    // Step 1: Validate Request
    const dto = validateRequest(req);

    // Step 2: Build DimensionSpec
    const dimensionSpec = buildDimensionSpec(dto);

    // Step 3: Resolve AggregationSpec
    const aggregationSpec = resolveAggregationSpec();

    // Steps 4-6: Call Service (QueryBuilder → Repository → Aggregation)
    const analyticsService = new AnalyticsService();
    const aggregatedData = await analyticsService.aggregate(
      dimensionSpec,
      aggregationSpec
    );

    // Step 7: Format Result
    const formattedResult = formatResult(
      aggregatedData,
      dto.format!,
      dto.chartType
    );

    // Step 8: Return Response
    res.status(200).json({
      success: true,
      data: formattedResult,
      metadata: {
        total: Array.isArray(aggregatedData) ? aggregatedData.length : 0,
        dimensions: dimensionSpec.dimensions,
        dateRange: dimensionSpec.dateRange,
        aggregation: aggregationSpec.name
      }
    });

  } catch (error) {
    // Error handling
    console.error('Error in getRevenueByChannel:', error);

    if (error instanceof Error) {
      res.status(400).json({
        success: false,
        error: error.message
      });
    } else {
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }
}

// ============================================================================
// Router Registration
// ============================================================================

import { Router } from 'express';

export function registerRevenueByChannelRoute(router: Router): void {
  router.get('/api/analytics/revenue-by-channel', getRevenueByChannel);
}

// ============================================================================
// Example Usage
// ============================================================================

/*
GET /api/analytics/revenue-by-channel?
  startDate=2024-01-01&
  endDate=2024-01-31&
  groupBy=channel,date&
  timeGrain=day&
  channels=organic,paid&
  format=chart&
  chartType=bar

Response:
{
  "success": true,
  "data": {
    "type": "bar",
    "data": {
      "labels": ["organic (Jan 1)", "paid (Jan 1)", ...],
      "datasets": [
        {
          "label": "Total Revenue",
          "data": [1500, 2300, ...]
        },
        {
          "label": "Order Count",
          "data": [20, 35, ...]
        }
      ]
    },
    "options": { ... }
  },
  "metadata": {
    "total": 60,
    "dimensions": ["channel", "date"],
    "dateRange": { "start": "2024-01-01", "end": "2024-01-31" },
    "aggregation": "revenue-by-channel"
  }
}
*/

// ============================================================================
// Key Takeaways
// ============================================================================

/*
1. ✅ Endpoint 遵循標準 8-step pipeline
2. ✅ DimensionSpec 使用語意化名稱 (不是 DB columns)
3. ✅ AggregationSpec.compute 是 pure function (no SQL)
4. ✅ Service Layer 處理 orchestration
5. ✅ Formatter 只做資料重組 (no computation)
6. ✅ 清楚的關注點分離
7. ✅ 易於測試和維護
8. ✅ 可擴展 (新增 dimension/aggregation/format 很容易)
*/
