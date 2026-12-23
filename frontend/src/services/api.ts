import axios from 'axios'
import type { BackendHealth } from '../types'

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
