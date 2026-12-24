import { useCallback, useEffect, useState } from 'react'
import { Header } from './components/Header'
import { Sidebar } from './components/Sidebar'
import { BaselineComparison } from './pages/BaselineComparison'
import { DataMonitoring } from './pages/DataMonitoring'
import { DecisionEngine } from './pages/DecisionEngine'
import { ExecutiveDashboard } from './pages/ExecutiveDashboard'
import { ExplainableAI } from './pages/ExplainableAI'
import { MaterialPriceForecasting } from './pages/MaterialPriceForecasting'
import { PurchaseOrderManagement } from './pages/PurchaseOrderManagement'
import { Reports } from './pages/Reports'
import { SupplierComparison } from './pages/SupplierComparison'
import { SupplierRiskAnalysis } from './pages/SupplierRiskAnalysis'
import { WhatIfSimulation } from './pages/WhatIfSimulation'
import { checkBackendHealth } from './services/api'
import type { BackendHealth, PageId } from './types'
import { ShipmentRiskPrediction } from './pages/ShipmentRiskPrediction'

export default function App() {
  const [activePage, setActivePage] = useState<PageId>('dashboard')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [backendOnline, setBackendOnline] = useState(false)
  const [health, setHealth] = useState<BackendHealth | null>(null)
  const [checkingBackend, setCheckingBackend] = useState(false)

  const refreshBackend = useCallback(async () => {
    setCheckingBackend(true)
    const res = await checkBackendHealth()
    setBackendOnline(res.online)
    setHealth(res.health)
    setCheckingBackend(false)
  }, [])

  useEffect(() => {
    refreshBackend()
  }, [refreshBackend])

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return <ExecutiveDashboard onNavigate={setActivePage} />
      case 'forecasting':
        return <MaterialPriceForecasting backendOnline={backendOnline} />
      case 'supplier-risk':
        return <SupplierRiskAnalysis />
      case 'supplier-comparison':
        return <SupplierComparison />
      case 'decision-engine':
        return <DecisionEngine />
      case 'simulation':
        return <WhatIfSimulation />
      case 'baseline-comparison':
        return <BaselineComparison />
      case 'explainable-ai':
        return <ExplainableAI backendOnline={backendOnline} />
      case 'purchase-orders':
        return <PurchaseOrderManagement />
      case 'monitoring':
        return (
          <DataMonitoring
            backendOnline={backendOnline}
            health={health}
            onRefreshBackend={refreshBackend}
            checkingBackend={checkingBackend}
          />
        )
      case 'reports':
        return <Reports />
      case 'shipment-risk-prediction':
        return <ShipmentRiskPrediction />
      default:
        return <ExecutiveDashboard onNavigate={setActivePage} />
    }
  }

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        backendOnline={backendOnline}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Header
          activePage={activePage}
          onOpenMenu={() => setSidebarOpen(true)}
          backendOnline={backendOnline}
          onRefreshBackend={refreshBackend}
          checkingBackend={checkingBackend}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto">
          {renderPage()}
        </main>
      </div>
    </div>
  )
}
