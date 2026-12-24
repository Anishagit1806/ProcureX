
import { useState } from 'react'
import { Activity, AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react'
import { fetchShipmentRiskSample, predictShipmentRisk } from '../services/api'
import type { ShipmentRiskResult } from '../types'

const fields = [
  { name: 'Type', label: 'Order Type', numeric: false },
  { name: 'Days for shipment (scheduled)', label: 'Scheduled Shipping Days', numeric: true },
  { name: 'Benefit per order', label: 'Benefit per Order', numeric: true },
  { name: 'Sales per customer', label: 'Sales per Customer', numeric: true },
  { name: 'Category Name', label: 'Category Name', numeric: false },
  { name: 'Customer Segment', label: 'Customer Segment', numeric: false },
  { name: 'Department Name', label: 'Department Name', numeric: false },
  { name: 'Market', label: 'Market', numeric: false },
  { name: 'Order Region', label: 'Order Region', numeric: false },
  { name: 'Order Country', label: 'Order Country', numeric: false },
  { name: 'Order State', label: 'Order State', numeric: false },
  { name: 'Shipping Mode', label: 'Shipping Mode', numeric: false },
  { name: 'Order Item Discount', label: 'Order Item Discount', numeric: true },
  { name: 'Order Item Discount Rate', label: 'Discount Rate', numeric: true },
  { name: 'Order Item Product Price', label: 'Product Price per Item', numeric: true },
  { name: 'Order Item Quantity', label: 'Item Quantity', numeric: true },
  { name: 'Order Item Profit Ratio', label: 'Profit Ratio', numeric: true },
  { name: 'Product Category Id', label: 'Product Category ID', numeric: true },
  { name: 'Product Price', label: 'Product Price', numeric: true },
]

export function ShipmentRiskPrediction() {
  const [values, setValues] = useState<Record<string, string>>({})
  const [result, setResult] = useState<ShipmentRiskResult | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [sampleLoading, setSampleLoading] = useState(false)

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setLoading(true)
    setError('')
    setResult(null)

    try {
      const payload: Record<string, string | number> = {}

      for (const field of fields) {
        const value = values[field.name]?.trim()

        if (!value) {
          throw new Error(`Please enter ${field.label}.`)
        }

        if (field.numeric) {
          const number = Number(value)

          if (!Number.isFinite(number)) {
            throw new Error(`${field.label} must be a valid number.`)
          }

          payload[field.name] = number
        } else {
          payload[field.name] = value
        }
      }

      const prediction = await predictShipmentRisk(payload)
      setResult(prediction)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Prediction failed. Please check your backend connection.'
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium text-teal-700">Machine Learning</p>
        <h2 className="text-2xl font-bold text-slate-900">
          Shipment Risk Prediction
        </h2>
        <p className="text-sm text-slate-500 mt-1">
          Predict shipment-level late-delivery risk using the trained XGBoost model.
        </p>
      </div>

      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-sm text-blue-900">
        <strong>Model information:</strong> Trained using DataCo Supply Chain
        data. This predicts shipment-level late-delivery risk, not automotive
        supplier-level risk. Enter all 19 input features.
      </div>

      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
        <div>
          <h3 className="font-semibold text-slate-900">Shipment input details</h3>
          <p className="text-xs text-slate-500 mt-1">
            Provide values matching the model's training data.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {fields.map((field) => (
            <label key={field.name} className="space-y-1">
              <span className="text-sm font-medium text-slate-700">
                {field.label}
              </span>
              <input
                required
                type={field.numeric ? 'number' : 'text'}
                step={field.numeric ? 'any' : undefined}
                value={values[field.name] ?? ''}
                onChange={(event) =>
                  setValues((previous) => ({
                    ...previous,
                    [field.name]: event.target.value,
                  }))
                }
                placeholder={`Enter ${field.label.toLowerCase()}`}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
              />
            </label>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={sampleLoading || loading}
            onClick={async () => {
              setSampleLoading(true)
              setError('')
              setResult(null)
              try {
                const sample = await fetchShipmentRiskSample(0)
                const formValues: Record<string, string> = {}
                for (const [key, value] of Object.entries(sample.record)) {
                  formValues[key] = value === null ? '' : String(value)
                }
                setValues(formValues)
                setResult(sample.result)
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Could not load a real DataCo sample.')
              } finally {
                setSampleLoading(false)
              }
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-teal-600 px-5 py-2.5 text-sm font-semibold text-teal-700 hover:bg-teal-50 disabled:opacity-60"
          >
            {sampleLoading ? 'Loading real dataset row…' : 'Predict Real Dataset Sample'}
          </button>
          <button
            type="submit"
            disabled={loading || sampleLoading}
          className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Activity className="w-4 h-4" />
          )}
          {loading ? 'Predicting...' : 'Predict Shipment Risk'}
          </button>
        </div>
      </form>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertTriangle className="inline w-4 h-4 mr-2" />
          {error}
        </div>
      )}

      {result && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            <h3 className="font-semibold text-slate-900">
              Prediction generated successfully
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-slate-50 rounded-xl p-4">
              <p className="text-sm text-slate-500">Prediction</p>
              <p className={`text-lg font-bold mt-1 ${
                result.risk_probability >= result.threshold
                  ? 'text-red-600'
                  : 'text-emerald-600'
              }`}>
                {result.prediction}
              </p>
            </div>

            <div className="bg-slate-50 rounded-xl p-4">
              <p className="text-sm text-slate-500">Estimated Risk Probability</p>
              <p className="text-3xl font-bold text-slate-900 mt-1">
                {result.risk_probability.toFixed(2)}%
              </p>
              <div className="h-2 bg-slate-200 rounded-full mt-3 overflow-hidden">
                <div
                  className="h-full bg-teal-500 rounded-full"
                  style={{ width: `${Math.min(100, Math.max(0, result.risk_probability))}%` }}
                />
              </div>
            </div>
          </div>

          <div className="text-sm text-slate-600 space-y-1">
            <p>Model: <strong>{result.model}</strong></p>
            <p>Dataset: <strong>{result.dataset}</strong></p>
            <p>Validation ROC-AUC: <strong>{(result.validation_auc * 100).toFixed(2)}%</strong></p>
            <p>Classification threshold: <strong>{result.threshold}%</strong></p>
            <p>Input source: <strong>Manual input or real DataCo dataset row</strong></p>
          </div>

          <p className="text-xs text-slate-500">
            This is a model-estimated probability, not a guaranteed delivery outcome.
          </p>
        </div>
      )}
    </div>
  )
}
