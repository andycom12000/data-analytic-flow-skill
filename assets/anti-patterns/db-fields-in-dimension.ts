/**
 * Anti-Pattern: DB Schema in DimensionSpec
 *
 * 🚨 這是錯誤的實作方式,請勿模仿!
 *
 * 問題: DimensionSpec 包含 DB table names, column names, 或 SQL expressions
 */

import { DimensionSpec } from '../domain/models';

// ============================================================================
// ❌ BAD Example 1: Dimensions 包含 DB Column Names
// ============================================================================

const badDimension1: DimensionSpec = {
  // ❌ 直接使用 DB table.column 格式
  dimensions: [
    'user_channels.channel_name',
    'DATE(orders.created_at)',
    'users.region'
  ],

  dateRange: {
    start: new Date('2024-01-01'),
    end: new Date('2024-01-31')
  }
};

// ============================================================================
// ❌ BAD Example 2: DimensionSpec 包含 SQL Expressions
// ============================================================================

const badDimension2: DimensionSpec = {
  dimensions: [
    'channel',  // OK
    "DATE_FORMAT(orders.created_at, '%Y-%m-%d')",  // ❌ SQL function
    'CASE WHEN users.total_orders > 10 THEN "VIP" ELSE "Regular" END'  // ❌ SQL CASE
  ],

  dateRange: {
    start: new Date('2024-01-01'),
    end: new Date('2024-01-31')
  }
};

// ============================================================================
// ❌ BAD Example 3: Filters 包含 SQL WHERE Clause
// ============================================================================

const badDimension3: DimensionSpec = {
  dimensions: ['channel'],

  dateRange: {
    start: new Date('2024-01-01'),
    end: new Date('2024-01-31')
  },

  // ❌ 直接寫 SQL WHERE conditions
  filters: {
    sql: `
      WHERE orders.amount > 100
        AND user_channels.channel_name IN ('organic', 'paid')
        AND users.region = 'US'
    `
  }
};

// ============================================================================
// ❌ BAD Example 4: DimensionSpec 包含 JOIN 邏輯
// ============================================================================

const badDimension4: DimensionSpec = {
  dimensions: ['channel', 'product_category'],

  // ❌ 在 Domain Layer 定義 JOIN
  joins: [
    {
      table: 'user_channels',
      on: 'orders.user_id = user_channels.user_id',
      type: 'LEFT'
    },
    {
      table: 'products',
      on: 'orders.product_id = products.id',
      type: 'LEFT'
    }
  ],

  dateRange: {
    start: new Date('2024-01-01'),
    end: new Date('2024-01-31')
  }
};

// ============================================================================
// ❌ BAD Example 5: DimensionSpec 知道 Table Schema
// ============================================================================

const badDimension5: DimensionSpec = {
  dimensions: ['channel'],

  // ❌ 指定 base table
  baseTable: 'orders',

  // ❌ 指定欄位別名
  columnAliases: {
    'user_channels.channel_name': 'channel',
    'DATE(orders.created_at)': 'date'
  },

  dateRange: {
    start: new Date('2024-01-01'),
    end: new Date('2024-01-31')
  }
};

// ============================================================================
// 為何有害?
// ============================================================================

/*
1. **Domain Layer 耦合 Infrastructure**
   - DimensionSpec 是 Domain Model,不該知道 DB schema
   - 違反 Clean Architecture 的依賴方向

2. **修改 DB Schema 需要改 Domain Code**
   - 如果重新命名 table 或 column,所有 DimensionSpec 都要改
   - 應該只改 Infrastructure Layer 的 mapping

3. **無法抽換 Data Source**
   - 如果要從 API 或 NoSQL 取得資料,DimensionSpec 無法重用
   - 語意化的 DimensionSpec 可以跨 data sources

4. **語意不清晰**
   - `'user_channels.channel_name'` 是實作細節
   - `'channel'` 才是 business concept

5. **測試困難**
   - Domain logic 測試需要知道 DB schema
   - 無法用簡單的 mock 測試

6. **維護困難**
   - Business logic 和 DB schema 混在一起
   - 難以理解和修改
*/

// ============================================================================
// ✅ CORRECT Approach
// ============================================================================

// ✅ GOOD: 語意化的 DimensionSpec
const goodDimension: DimensionSpec = {
  // ✅ 使用 business concepts
  dimensions: ['channel', 'date', 'region'],

  // ✅ 語意化的 timeGrain
  timeGrain: 'day',

  dateRange: {
    start: new Date('2024-01-01'),
    end: new Date('2024-01-31')
  },

  // ✅ 語意化的 filters
  filters: {
    channel: ['organic', 'paid'],
    region: ['US', 'EU'],
    minOrderValue: 100
  }
};

// ============================================================================
// ✅ CORRECT Architecture: Semantic → Physical Mapping
// ============================================================================

// ✅ Mapping 在 Infrastructure Layer (QueryBuilder)
class QueryBuilder {
  private dimensionMapping = {
    // ✅ Semantic name → DB expression
    'channel': {
      expression: 'user_channels.channel_name',
      requiredJoins: ['user_channels']
    },

    'date': {
      expression: 'DATE(orders.created_at)',
      requiredJoins: []
    },

    'region': {
      expression: 'users.region',
      requiredJoins: ['users']
    },

    'product_category': {
      expression: 'products.category',
      requiredJoins: ['products']
    },

    'customer_segment': {
      expression: `
        CASE
          WHEN users.total_orders > 10 THEN 'VIP'
          WHEN users.total_orders > 5 THEN 'Regular'
          ELSE 'New'
        END
      `,
      requiredJoins: ['users']
    }
  };

  // ✅ JOIN 定義也在 Infrastructure
  private joins = {
    'user_channels': {
      type: 'LEFT',
      table: 'user_channels',
      on: 'orders.user_id = user_channels.user_id'
    },
    'users': {
      type: 'LEFT',
      table: 'users',
      on: 'orders.user_id = users.id'
    },
    'products': {
      type: 'LEFT',
      table: 'products',
      on: 'orders.product_id = products.id'
    }
  };

  // ✅ 轉換 semantic → physical
  mapDimension(semanticDimension: string): string {
    const mapping = this.dimensionMapping[semanticDimension];
    if (!mapping) {
      throw new Error(`Unknown dimension: ${semanticDimension}`);
    }
    return mapping.expression;
  }

  // ✅ 決定需要的 JOINs
  getRequiredJoins(dimensions: string[]): string[] {
    const joinSet = new Set<string>();

    dimensions.forEach(dim => {
      const mapping = this.dimensionMapping[dim];
      if (mapping?.requiredJoins) {
        mapping.requiredJoins.forEach(j => joinSet.add(j));
      }
    });

    return Array.from(joinSet);
  }
}

// ============================================================================
// ✅ Usage Example: Clean Separation
// ============================================================================

// ✅ Domain Layer: 語意化的 DimensionSpec
const dimensionSpec: DimensionSpec = {
  dimensions: ['channel', 'product_category', 'date'],
  timeGrain: 'day',
  dateRange: {
    start: new Date('2024-01-01'),
    end: new Date('2024-01-31')
  },
  filters: {
    channel: ['organic', 'paid']
  }
};

// ✅ Infrastructure Layer: Semantic → SQL
const queryBuilder = new QueryBuilder();

// 1. Map dimensions
const sqlDimensions = dimensionSpec.dimensions.map(dim =>
  queryBuilder.mapDimension(dim)
);
// Result: [
//   'user_channels.channel_name',
//   'products.category',
//   'DATE(orders.created_at)'
// ]

// 2. Determine JOINs
const requiredJoins = queryBuilder.getRequiredJoins(dimensionSpec.dimensions);
// Result: ['user_channels', 'products']

// 3. Build SQL
const sql = `
  SELECT
    ${sqlDimensions.join(', ')}
  FROM orders
  ${requiredJoins.map(j => {
    const join = queryBuilder.joins[j];
    return `${join.type} JOIN ${join.table} ON ${join.on}`;
  }).join('\n')}
  WHERE DATE(orders.created_at) >= '2024-01-01'
    AND DATE(orders.created_at) <= '2024-01-31'
    AND user_channels.channel_name IN ('organic', 'paid')
  GROUP BY ${sqlDimensions.join(', ')}
`;

// ============================================================================
// ✅ Benefits of Semantic Approach
// ============================================================================

/*
1. **DB Schema 變更只影響 Infrastructure**
   - 重新命名 table/column → 只改 dimensionMapping
   - Domain Layer 完全不受影響

2. **可重用 DimensionSpec**
   - 相同的 DimensionSpec 可用於不同 data sources
   - 只需實作不同的 QueryBuilder

3. **清楚的關注點分離**
   - Domain: 定義 "what" (business requirements)
   - Infrastructure: 定義 "how" (implementation)

4. **易於測試**
   - Domain logic 不需要知道 DB schema
   - 可以用簡單的 semantic names 測試

5. **Business-Friendly**
   - DimensionSpec 使用 business 語言
   - Non-technical stakeholders 可以理解

6. **易於維護**
   - 新增 dimension 只需在 mapping 加一筆
   - 不需要修改 Domain code
*/

// ============================================================================
// ✅ How to Add a New Dimension
// ============================================================================

/*
Step 1: 在 QueryBuilder 新增 mapping (Infrastructure Layer)
*/
class UpdatedQueryBuilder extends QueryBuilder {
  private dimensionMapping = {
    ...this.dimensionMapping,

    // ✅ 新增 'device_type' dimension
    'device_type': {
      expression: 'sessions.device_type',
      requiredJoins: ['sessions']
    }
  };

  private joins = {
    ...this.joins,

    // ✅ 新增 sessions JOIN (如果需要)
    'sessions': {
      type: 'LEFT',
      table: 'sessions',
      on: 'orders.session_id = sessions.id'
    }
  };
}

/*
Step 2: DimensionSpec 可以立即使用新 dimension
*/
const newDimensionSpec: DimensionSpec = {
  dimensions: ['channel', 'device_type'],  // ✅ 直接使用!
  dateRange: {
    start: new Date('2024-01-01'),
    end: new Date('2024-01-31')
  }
};

// ✅ 不需要修改任何 Domain code!

// ============================================================================
// ✅ How to Change DB Schema
// ============================================================================

/*
Scenario: 將 'user_channels' table 重新命名為 'channels'

Step 1: 只需更新 QueryBuilder mapping
*/
class SchemaUpdatedQueryBuilder extends QueryBuilder {
  private dimensionMapping = {
    ...this.dimensionMapping,

    'channel': {
      expression: 'channels.name',  // ✅ 改這裡
      requiredJoins: ['channels']   // ✅ 改這裡
    }
  };

  private joins = {
    ...this.joins,

    'channels': {  // ✅ 改這裡
      type: 'LEFT',
      table: 'channels',
      on: 'orders.user_id = channels.user_id'
    }
  };
}

/*
Step 2: DimensionSpec 完全不需要改!
*/
const unchangedDimensionSpec: DimensionSpec = {
  dimensions: ['channel'],  // ✅ 保持不變!
  dateRange: {
    start: new Date('2024-01-01'),
    end: new Date('2024-01-31')
  }
};

// ============================================================================
// Summary
// ============================================================================

/*
🚨 Never do this:
- ❌ 在 DimensionSpec.dimensions 使用 DB table/column names
- ❌ 在 DimensionSpec 包含 SQL expressions
- ❌ 在 DimensionSpec.filters 寫 SQL WHERE clause
- ❌ 在 DimensionSpec 定義 JOINs
- ❌ 讓 Domain Layer 知道 DB schema

✅ Always do this:
- ✅ DimensionSpec.dimensions 使用 business concepts
- ✅ 在 Infrastructure Layer (QueryBuilder) 定義 semantic → physical mapping
- ✅ 保持 DimensionSpec 與 DB schema 解耦
- ✅ 使用語意化的 filter names
- ✅ 讓 Infrastructure 決定需要哪些 JOINs

Rationale:
- 維持 Clean Architecture 的依賴方向
- DB schema 變更不影響 Domain Layer
- DimensionSpec 可跨 data sources 重用
- Business logic 清晰易懂
- 易於測試和維護
*/
