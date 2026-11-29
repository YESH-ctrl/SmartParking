import React, { useState, useEffect, useMemo } from 'react'
import {
  BarChart3,
  TrendingUp,
  PieChart as PieIcon,
  Clock,
  Sparkles,
  Zap,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  Layers,
  ArrowUpRight,
  Filter,
  CreditCard,
  DollarSign,
  Activity,
  Car,
  Compass,
} from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
} from 'recharts'
import { analyticsService } from '@/services/admin/analyticsService'
import { UtilisationAnalytics, RevenueAnalytics } from '@/types/admin'

export const AnalyticsDashboard: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'UTILISATION' | 'REVENUE'>('UTILISATION')
  const [utilisation, setUtilisation] = useState<UtilisationAnalytics | null>(null)
  const [revenue, setRevenue] = useState<RevenueAnalytics | null>(null)
  const [loading, setLoading] = useState<boolean>(true)

  useEffect(() => {
    async function load() {
      setLoading(true)
      try {
        const [uData, rData] = await Promise.all([
          analyticsService.getUtilisationAnalytics(),
          analyticsService.getRevenueAnalytics(),
        ])
        setUtilisation(uData)
        setRevenue(rData)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  const COLORS = ['#4f46e5', '#06b6d4', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6']

  return (
    <div className="space-y-6">
      {/* Header & Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-indigo-600" />
            Advanced Parking Analytics & Business Intelligence
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Data-driven insights into customer dwell time, bay turnover, vehicle category distribution, and revenue.
          </p>
        </div>

        <div className="flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200">
          <button
            onClick={() => setActiveTab('UTILISATION')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${activeTab === 'UTILISATION'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
              }`}
          >
            Utilisation & Demand
          </button>
          <button
            onClick={() => setActiveTab('REVENUE')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${activeTab === 'REVENUE'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
              }`}
          >
            Revenue & FinTech
          </button>
        </div>
      </div>

      {activeTab === 'UTILISATION' ? (
        /* ========================================================================= */
        /* TAB 1: UTILISATION & DEMAND ANALYTICS */
        /* ========================================================================= */
        <div className="space-y-6">
          {/* Top Utilisation KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <div className="text-xs text-slate-500 font-medium">Average Dwell Duration</div>
              <div className="text-2xl font-bold text-slate-900 mt-1">
                {utilisation?.averageParkingDurationMinutes || 84} mins
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">1h 24m average session</div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <div className="text-xs text-slate-500 font-medium">Bay Turnover Rate</div>
              <div className="text-2xl font-bold text-indigo-600 mt-1">
                {utilisation?.parkingTurnoverRate || 1.13}x
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Departures / Bay / Day</div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <div className="text-xs text-slate-500 font-medium">Peak Occupancy Index</div>
              <div className="text-2xl font-bold text-rose-600 mt-1">
                {utilisation?.peakOccupancyPercentage || 83.2}%
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Peak hour: 12:45 PM</div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <div className="text-xs text-slate-500 font-medium">Allocation Success Rate</div>
              <div className="text-2xl font-bold text-emerald-600 mt-1">
                {utilisation?.allocationSuccessRate || 97.2}%
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Snug-fit algorithm score</div>
            </div>
          </div>

          {/* Charts Row: Peak Arrival Hours vs Vehicle Categories */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Peak Arrival & Departure Inflow */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center justify-between">
                <span>Peak Traffic Hours (Arrival Inflow)</span>
                <span className="text-xs font-mono text-slate-400">Hourly Distribution</span>
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={utilisation?.peakArrivalHours || []}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="hour" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#4f46e5" radius={[4, 4, 0, 0]} name="Vehicle Arrivals" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Vehicle Category Share */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center justify-between">
                <span>Vehicle Category Distribution</span>
                <span className="text-xs font-mono text-slate-400">Demand Share</span>
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={utilisation?.vehicleCategoryDistribution || []}
                      dataKey="count"
                      nameKey="category"
                      cx="50%"
                      cy="50%"
                      outerRadius={85}
                      label={({ name, percent }: any) => `${name} ${(percent * 100).toFixed(0)}%`}
                    >
                      {(utilisation?.vehicleCategoryDistribution || []).map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Automated Operational Insights Card */}
          <div className="bg-gradient-to-r from-indigo-50 to-blue-50 border border-indigo-200/80 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-indigo-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-600" />
              Derived Operational Intelligence & Observations
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-indigo-950">
              {(utilisation?.insights || []).map((ins, i) => (
                <div key={i} className="flex items-start gap-2 bg-white/70 p-3 rounded-xl border border-indigo-100">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{ins}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* ========================================================================= */
        /* TAB 2: FINANCIAL & REVENUE ANALYTICS */
        /* ========================================================================= */
        <div className="space-y-6">
          {/* Top Revenue KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <div className="text-xs text-slate-500 font-medium">Today's Revenue</div>
              <div className="text-2xl font-bold text-emerald-600 mt-1">
                ₹{revenue?.todayRevenue?.toLocaleString() || '14,250'}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Paid Tax Invoices</div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <div className="text-xs text-slate-500 font-medium">This Week's Revenue</div>
              <div className="text-2xl font-bold text-slate-900 mt-1">
                ₹{revenue?.weeklyRevenue?.toLocaleString() || '92,600'}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Rolling 7 Days</div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <div className="text-xs text-slate-500 font-medium">This Month</div>
              <div className="text-2xl font-bold text-indigo-600 mt-1">
                ₹{revenue?.monthlyRevenue?.toLocaleString() || '384,500'}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">November 2026</div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <div className="text-xs text-slate-500 font-medium">Avg Transaction Value</div>
              <div className="text-2xl font-bold text-slate-800 mt-1">
                ₹{revenue?.averageTransactionValue || '77.03'}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Per Completed Parking</div>
            </div>
          </div>

          {/* Daily Trend Area Chart */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center justify-between">
              <span>7-Day Daily Revenue Trend</span>
              <span className="text-xs font-mono text-slate-400">INR Collected</span>
            </h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={revenue?.trendsDaily || []}>
                  <defs>
                    <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="amount"
                    stroke="#10b981"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#colorRevenue)"
                    name="Daily Revenue (₹)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Category Revenue Breakdown vs Payment Methods */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Revenue by Vehicle Category</h3>
              <div className="space-y-2.5">
                {(revenue?.revenueByCategory || []).map((cat) => (
                  <div key={cat.category} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-slate-700">{cat.category}</span>
                      <span className="font-mono text-slate-900">
                        ₹{cat.amount.toLocaleString()} ({cat.percentage}%)
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-indigo-600 rounded-full" style={{ width: `${cat.percentage}%` }}></div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Payment Collection Methods</h3>
              <div className="space-y-2.5">
                {(revenue?.revenueByMethod || []).map((m) => (
                  <div key={m.method} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-slate-700">{m.method}</span>
                      <span className="font-mono text-slate-900">
                        ₹{m.amount.toLocaleString()} ({m.percentage}%)
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${m.percentage}%` }}></div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
