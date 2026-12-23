import { useMemo, useState } from 'react'
import { Download, Plus, Search, Trash2, X } from 'lucide-react'
import { Badge } from '../components/Badge'
import { DataNotice } from '../components/DataNotice'
import { realData } from '../services/dataStore'
import { downloadCsv, formatCurrency } from '../utils/format'
import type { PurchaseOrderRecord } from '../types'

export function PurchaseOrderManagement() {
  const [orders, setOrders] = useState<PurchaseOrderRecord[]>(realData.purchase_orders)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [showForm, setShowForm] = useState(false)
  const [newSupplierId, setNewSupplierId] = useState(realData.suppliers[0]?.supplier_id ?? '')
  const [newMaterial, setNewMaterial] = useState('MAT99001')
  const [newQty, setNewQty] = useState(500)
  const [newPrice, setNewPrice] = useState(125.5)
  const [newExpectedDate, setNewExpectedDate] = useState('2027-01-15')

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return orders.filter((o) => {
      if (statusFilter !== 'All' && o.status !== statusFilter) return false
      if (
        q &&
        !o.po_number.toLowerCase().includes(q) &&
        !o.supplier_name.toLowerCase().includes(q) &&
        !o.material_number.toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })
  }, [orders, search, statusFilter])

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault()
    const sup = realData.suppliers.find((s) => s.supplier_id === newSupplierId)
    const today = new Date().toISOString().slice(0, 10)
    const created: PurchaseOrderRecord = {
      po_number: `PO-NEW-${String(orders.length + 1).padStart(4, '0')}`,
      supplier_id: newSupplierId,
      supplier_name: sup?.supplier_name ?? newSupplierId,
      commodity: sup?.commodity ?? 'Metal',
      material_number: newMaterial.trim() || 'MAT-CUSTOM',
      order_date: today,
      quantity: newQty,
      unit_price: newPrice,
      total_cost: Number((newQty * newPrice).toFixed(2)),
      plant: sup?.primary_plant ?? 'DE01',
      buyer: 'Procurement Manager',
      expected_delivery_date: newExpectedDate,
      actual_delivery_date: '',
      status: 'Pending',
      delay_days: 0,
    }
    setOrders((prev) => [created, ...prev])
    setShowForm(false)
  }

  const handleStatusChange = (poNum: string, status: string) => {
    setOrders((prev) => prev.map((o) => (o.po_number === poNum ? { ...o, status } : o)))
  }

  const handleDelete = (poNum: string) => {
    setOrders((prev) => prev.filter((o) => o.po_number !== poNum))
  }

  return (
    <div className="space-y-6">
      <DataNotice variant="info" title="Purchase Order Workspace (Local Sample of 150 / 20,000 Real POs)">
        Initialized with 150 real purchase orders from `dataset/supplier_data/purchase_orders.csv`.
        Create, update status, delete, and CSV-export work immediately in browser state and will
        persist to PostgreSQL once Stage 2 FastAPI CRUD endpoints are connected.
      </DataNotice>

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search PO#, supplier, or material..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white"
          >
            <option value="All">All Statuses</option>
            <option value="Pending">Pending</option>
            <option value="On Time">On Time</option>
            <option value="Late">Late</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => downloadCsv('procurex_purchase_orders.csv', filtered as unknown as Record<string, unknown>[])}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <button
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f2744] hover:bg-[#1a3b63] px-3.5 py-2 text-xs font-semibold text-white"
          >
            {showForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            {showForm ? 'Cancel' : 'Create PO'}
          </button>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="bg-white border-2 border-teal-500/40 rounded-xl p-5 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4 items-end text-xs"
        >
          <label className="space-y-1 font-medium text-slate-600 lg:col-span-2">
            Supplier
            <select
              value={newSupplierId}
              onChange={(e) => setNewSupplierId(e.target.value)}
              className="w-full mt-1 border border-slate-200 rounded-lg px-2.5 py-2 text-sm bg-white"
            >
              {realData.suppliers.slice(0, 40).map((s) => (
                <option key={s.supplier_id} value={s.supplier_id}>
                  {s.supplier_name} ({s.commodity})
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 font-medium text-slate-600">
            Material #
            <input
              value={newMaterial}
              onChange={(e) => setNewMaterial(e.target.value)}
              className="w-full mt-1 border border-slate-200 rounded-lg px-2.5 py-2 text-sm"
            />
          </label>
          <label className="space-y-1 font-medium text-slate-600">
            Quantity
            <input
              type="number"
              min={1}
              value={newQty}
              onChange={(e) => setNewQty(Math.max(1, Number(e.target.value) || 1))}
              className="w-full mt-1 border border-slate-200 rounded-lg px-2.5 py-2 text-sm font-mono"
            />
          </label>
          <label className="space-y-1 font-medium text-slate-600">
            Unit Price ($)
            <input
              type="number"
              min={0.01}
              step={0.01}
              value={newPrice}
              onChange={(e) => setNewPrice(Math.max(0.01, Number(e.target.value) || 1))}
              className="w-full mt-1 border border-slate-200 rounded-lg px-2.5 py-2 text-sm font-mono"
            />
          </label>
          <div className="space-y-1">
            <p className="text-[11px] text-slate-500">Auto Total: <strong className="text-[#0f2744]">{formatCurrency(newQty * newPrice)}</strong></p>
            <input
              type="date"
              value={newExpectedDate}
              onChange={(e) => setNewExpectedDate(e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs mb-1"
            />
            <button
              type="submit"
              className="w-full rounded-lg bg-teal-600 hover:bg-teal-700 text-white py-2 font-semibold"
            >
              Save Order
            </button>
          </div>
        </form>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 text-left">PO Number</th>
                <th className="px-4 py-3 text-left">Supplier</th>
                <th className="px-4 py-3 text-left">Material</th>
                <th className="px-4 py-3 text-right">Qty</th>
                <th className="px-4 py-3 text-right">Unit Price</th>
                <th className="px-4 py-3 text-right">Total Cost</th>
                <th className="px-4 py-3 text-left">Expected</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.slice(0, 40).map((o) => (
                <tr key={o.po_number} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-mono font-semibold text-[#0f2744]">{o.po_number}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-800">{o.supplier_name}</p>
                    <p className="text-[11px] text-slate-500">{o.commodity} · {o.plant}</p>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">{o.material_number}</td>
                  <td className="px-4 py-3 text-right font-mono">{o.quantity.toLocaleString()}</td>
                  <td className="px-4 py-3 text-right font-mono">{formatCurrency(o.unit_price)}</td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-[#0f2744]">
                    {formatCurrency(o.total_cost)}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{o.expected_delivery_date}</td>
                  <td className="px-4 py-3">
                    <select
                      value={o.status}
                      onChange={(e) => handleStatusChange(o.po_number, e.target.value)}
                      className="text-xs font-semibold rounded-full border border-slate-200 px-2.5 py-1 bg-white"
                    >
                      <option value="Pending">Pending</option>
                      <option value="On Time">On Time</option>
                      <option value="Late">Late</option>
                    </select>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => handleDelete(o.po_number)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded"
                      title="Delete PO"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 text-xs text-slate-500 flex items-center justify-between">
          <span>Showing {Math.min(40, filtered.length)} of {filtered.length} loaded orders</span>
          <Badge variant="slate">Auto-calculated totals</Badge>
        </div>
      </div>
    </div>
  )
}
