
# 數據分析後端整體架構設計 Plan

> 目的：此文件作為「數據分析後端架構」的基礎藍圖，用於後續 prompt / 設計討論 / 實作參考。  
> 核心目標：**高擴充性、低耦合、可預期流程、不被 DB / 圖表形式綁死**。

---

## 一、核心問題定義

系統需支援：

- 10 種以上 **Aggregation Formula（聚合公式）**
- 每種aggregation formula都是一個獨立的endpoint (也就是有10個以上的endpoint)
- 每個公式至少 `2^N` 種 **Dimension 組合**
- 輸出支援多種 **Visualization Type**
- 多資料來源（ClickHouse + 已經ORM service化的Redis）
- 嚴禁在ClickHouse ORM，僅 Raw SQL
- Endpoint-Service-Repository 三層式架構
- Clean Architecture
- 高度可預期的 endpoint 流程

---

## 二、核心抽象與責任劃分

### 1. 抽象層依賴方向（由外向內）

```
Endpoint
  ↓
Application Service
  ↓
Domain (Aggregation / Dimension / Metric)
  ↓
Infrastructure (DB Adapter / SQL Builder)
```

**依賴只能向內**：  
Domain 不知道 DB 是 ClickHouse 或是任何其他種類的TSDB。

---

## 三、核心 Domain Model

### 1. DimensionSpec（「我想怎麼切資料」）

- 只描述 *語意*，不描述 DB schema
- 不包含 SQL / Table / Column 名稱

**概念責任**
- Grouping Keys
- 時間區間語意
- 關聯維度（如 shift）

```
DimensionSpec
 ├─ TimeRange
 ├─ Dimensions[]   // shift / product / eqp / wo
 └─ Grain          // hour / day / shift
```

> DimensionSpec = 分析問題的「視角」

---

### 2. AggregationSpec（「我想算什麼」）

每一種指標 = 一個 AggregationSpec

**責任**
- 定義指標語意
- 定義所需資料角色（numerator / denominator）
- 不碰 SQL，不碰 Join 實作

```
AggregationSpec
 ├─ MetricId
 ├─ RequiredFacts[]
 ├─ ComputeFormula
 └─ ResultType
```

範例語意：

- 班別達成率
  - Numerator: pass_count
  - Denominator: target_qty

---

### 3. Metric Contract（重要）

> 「這個 Aggregation 需要哪些資料，資料必須長怎樣？」

這是 **Aggregation 與 QueryBuilder 的契約**

```
MetricContract
 ├─ FactName
 ├─ SemanticType   // count / sum / rate
 ├─ Filters
 └─ TimeScope
```

Aggregation **只能要求 Contract**
QueryBuilder **負責滿足 Contract**

---

## 四、Query Builder 架構（Raw SQL 核心）

### 1. Semantic → Physical 轉換

```
Domain Semantic
   ↓
MetricContract
   ↓
LogicalQuery
   ↓
DB Dialect (ClickHouse / Pg / ...)
   ↓
Raw SQL
```

### 2. LogicalQuery（中介層）

LogicalQuery 是 **SQL AST 的簡化版**

```
LogicalQuery
 ├─ From (FactSource)
 ├─ Select (Metrics)
 ├─ GroupBy (Dimensions)
 ├─ Filters
 └─ TimeWindow
```

> 此層不含任何 DB-specific syntax

---

### 3. DB Adapter / Dialect

```
IDbDialect
 ├─ BuildSelect()
 ├─ BuildGroupBy()
 ├─ BuildTimeFilter()
 └─ Compile()
```

- ClickHouseDialect
- PostgresDialect

→ 可獨立演進

---

## 五、Aggregation 與 Dimension 如何組合

### ❌ 不建議

- 每種公式 × 每種 dimension 組合 = 一個策略
- SQL hardcode 在 Service

### ✅ 建議

```
Endpoint
  ↓
AggregationService
  ↓
AggregationSpec + DimensionSpec
  ↓
QueryPlanFactory
  ↓
QueryBuilder
```

AggregationSpec 不感知 Dimension 細節  
DimensionSpec 不感知指標內容

---

## 六、Visualization Formatter 架構

### 核心原則

- 聚合結果 ≠ 圖表格式
- Formatter 是最後一步

```
AggregationResult
  ↓
IVisualizationFormatter
  ↓
ChartPayload
```

```
IVisualizationFormatter
 ├─ BarChartFormatter
 ├─ LineChartFormatter
 ├─ SingleValueFormatter
 └─ PieChartFormatter
```

Formatter 不得重新計算數值

---

## 七、Endpoint 流程標準化（避免歪掉）

### 建議固定 Pipeline

```
1. Validate Request
2. Build DimensionSpec
3. Resolve AggregationSpec
4. Build QueryPlan
5. Execute Query
6. Aggregate Result
7. Format Visualization
8. Return Response
```

→ 所有 endpoint **流程一致，只替換策略**

---

## 八、Repository 設計原則

- Repository 只接收 **LogicalQuery**
- Repository 不認得 AggregationSpec
- Repository 不回傳 DTO，只回 Raw Fact

```
FactRepository.Execute(LogicalQuery)
```

---

## 九、你目前最需要警惕的設計地雷

### 1. Aggregation 包含 SQL

❌ 公式一多一定炸

### 2. Dimension 混入 DB 欄位

❌ 無法跨 DB / 無法測試

### 3. Formatter 重新算數據

❌ 圖表與數值邏輯耦合

### 4. Endpoint 流程隨意長歪

❌ 系統後期不可維護

---

## 十、建議你「現在就不要做的事」

- 不用完整導入 DDD（Bounded Context / Entity / Aggregate）
- 不用 Event Sourcing
- 不用 GraphQL

👉 你現在要的是 **可組合的查詢與公式系統，不是理論完整性**

---

## 十一、下一步實作順序建議

1. DimensionSpec + AggregationSpec 定義
2. MetricContract 設計
3. LogicalQuery + QueryBuilder
4. ClickHouse Dialect
5. 單一 Aggregation PoC（班別達成率）
6. Formatter
