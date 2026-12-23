export type PageId =
  | 'dashboard'
  | 'forecasting'
  | 'supplier-risk'
  | 'supplier-comparison'
  | 'decision-engine'
  | 'simulation'
  | 'baseline-comparison'
  | 'explainable-ai'
  | 'purchase-orders'
  | 'monitoring'
  | 'reports'

export type CommodityKey = 'Aluminum' | 'Copper' | 'Steel' | 'Rubber'

export interface PricePoint {
  period: string
  price: number
}

export interface CommodityColumnMeta {
  original_name: string
  unit: string
  total_obs: number
  first_period: string | null
  last_period: string | null
  latest_price: number | null
}

export interface SupplierRecord {
  supplier_id: string
  supplier_name: string
  country: string
  commodity: string
  risk_level: 'Low' | 'Medium' | 'High'
  orders: number
  total_spend: number
  total_qty: number
  avg_unit_price: number
  late_deliveries: number
  on_time_deliveries: number
  late_rate_pct: number
  on_time_rate_pct: number
  avg_delay_days: number
  heuristic_risk_score: number
  primary_plant: string
}

export interface PurchaseOrderRecord {
  po_number: string
  supplier_id: string
  supplier_name: string
  commodity: string
  material_number: string
  order_date: string
  quantity: number
  unit_price: number
  total_cost: number
  plant: string
  buyer: string
  expected_delivery_date: string
  actual_delivery_date: string
  status: string
  delay_days: number
}

export interface MonthlySpendPoint {
  month: string
  spend: number
  orders: number
  late_rate_pct: number
}

export interface ShippingModeStat {
  mode: string
  total: number
  late_rate_pct: number
  avg_real_days: number
  avg_scheduled_days: number
}

export interface DatasetInventoryItem {
  name: string
  path: string
  records: number
  coverage: string
  status: 'loaded' | 'missing' | 'stale'
  source_type: string
  notes: string
}

export interface RealDataPayload {
  generated_at: string
  summary: {
    total_spend: number
    total_suppliers: number
    high_risk_suppliers: number
    medium_risk_suppliers: number
    low_risk_suppliers: number
    total_purchase_orders: number
    late_deliveries: number
    on_time_deliveries: number
    overall_late_rate_pct: number
    avg_heuristic_risk_score: number
    po_date_range: { min: string; max: string }
    risk_distribution: { level: string; count: number }[]
    commodity_distribution: { commodity: string; count: number }[]
  }
  monthly_spend: MonthlySpendPoint[]
  commodities: {
    meta: {
      source: string
      file: string
      updated_note: string
      columns: Record<CommodityKey, CommodityColumnMeta>
    }
    series: Record<CommodityKey, PricePoint[]>
  }
  suppliers: SupplierRecord[]
  purchase_orders: PurchaseOrderRecord[]
  dataco_summary: {
    total_shipments: number
    late_shipments: number
    late_rate_pct: number
    shipping_modes: ShippingModeStat[]
  }
  dataset_inventory: DatasetInventoryItem[]
}

export interface BackendHealth {
  status: string
  environment: string
  dataset_dir_exists: boolean
  database_configured: boolean
  twelve_data_configured: boolean
}
