import axios from 'axios'
import type { BackendHealth, ShipmentRiskResult, CommodityForecastResult, CommodityKey, ShipmentRiskSampleResponse } from '../types'

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 4000,
  headers: {
    'Content-Type': 'application/json',
  },
})

export async function checkBackendHealth(): Promise<{
  online: boolean
  health: BackendHealth | null
}> {
  try {
    const res = await apiClient.get<BackendHealth>('/api/health')
    return { online: true, health: res.data }
  } catch {
    return { online: false, health: null }
  }
}

/**
 * Attempts to fetch live data from a FastAPI endpoint.
 * Returns null cleanly when the backend route is offline or not yet implemented,
 * so the UI can show transparent dataset-backed or demo fallback views without errors.
 */
export async function tryFetchEndpoint<T>(path: string): Promise<T | null> {
  try {
    const res = await apiClient.get<T>(path)
    return res.data
  } catch {
    return null
  }
}
export async function predictShipmentRisk(
  payload: Record<string, string | number>
): Promise<ShipmentRiskResult> {
  const response = await apiClient.post<ShipmentRiskResult>(
    '/api/ml/shipment-risk',
    payload
  )
  return response.data
}

export async function fetchCommodityForecast(
  commodity: CommodityKey,
  horizon: number
): Promise<CommodityForecastResult> {
  const response = await apiClient.get<CommodityForecastResult>(
    '/api/ml/commodity-forecast',
    { params: { commodity, horizon }, timeout: 15000 }
  )
  return response.data
}

export async function fetchShipmentRiskSample(index = 0): Promise<ShipmentRiskSampleResponse> {
  const response = await apiClient.get<ShipmentRiskSampleResponse>(
    '/api/ml/shipment-risk/sample',
    { params: { index }, timeout: 15000 }
  )
  return response.data
}
