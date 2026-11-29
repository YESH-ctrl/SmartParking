import React, { useState, useEffect } from 'react'
import {
  Database,
  CheckCircle2,
  AlertCircle,
  Clock,
  RefreshCw,
  Search,
  Server,
  Layers,
  ShieldCheck,
  Zap,
  ArrowRight,
  Activity,
  Terminal,
  Check,
  X,
  Play,
} from 'lucide-react'
import {
  inspectorApi,
  TableCountItem,
  InspectorHealthStatus,
  DatabaseOperationLogItem,
  PersistenceTestResult,
} from '@/services/api/inspectorApi'

export const DatabaseInspectorPage: React.FC = () => {
  const [health, setHealth] = useState<InspectorHealthStatus | null>(null)
  const [tableCounts, setTableCounts] = useState<TableCountItem[]>([])
  const [operations, setOperations] = useState<DatabaseOperationLogItem[]>([])
  const [loading, setLoading] = useState<boolean>(true)

  // Record Search Verification State
  const [searchQuery, setSearchQuery] = useState<string>('')
  const [searchResult, setSearchResult] = useState<{ found: boolean; entity?: string; record?: any; error?: string } | null>(null)
  const [isSearching, setIsSearching] = useState<boolean>(false)

  // Persistence Test State
  const [testResults, setTestResults] = useState<PersistenceTestResult[]>([])
  const [isRunningTest, setIsRunningTest] = useState<boolean>(false)

  const loadInspectorData = async () => {
    setLoading(true)
    try {
      const [h, counts] = await Promise.all([
        inspectorApi.getHealthStatus(),
        inspectorApi.getTableCounts(),
      ])
      setHealth(h)
      setTableCounts(counts)
      setOperations(inspectorApi.getRecentOperations())
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadInspectorData()
  }, [])

  const handleSearchRecord = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!searchQuery.trim()) return
    setIsSearching(true)
    setSearchResult(null)
    try {
      const res = await inspectorApi.verifyRecord(searchQuery)
      setSearchResult(res)
      setOperations(inspectorApi.getRecentOperations())
    } finally {
      setIsSearching(false)
    }
  }

  const handleRunPersistenceTest = async () => {
    setIsRunningTest(true)
    setTestResults([])
    try {
      const results = await inspectorApi.runPersistenceVerificationTest()
      setTestResults(results)
      setOperations(inspectorApi.getRecentOperations())
      // Refresh counts after test
      const counts = await inspectorApi.getTableCounts()
      setTableCounts(counts)
    } finally {
      setIsRunningTest(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* 1. Header Banner */}
      <div className="bg-slate-900 text-white p-6 rounded-2xl shadow-sm border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-indigo-500/20 border border-indigo-400/30 rounded-xl text-indigo-400">
            <Database className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-300">
                Development Diagnostic Workspace
              </span>
              <span className="bg-amber-500/20 text-amber-300 border border-amber-400/30 text-[10px] font-mono px-2 py-0.5 rounded-full font-bold">
                DEVELOPMENT ONLY
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight mt-0.5">
              Database Inspector & Persistence Verification
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Verify live PostgreSQL tables, inspect database-generated UUIDs, and validate relational consistency.
            </p>
          </div>
        </div>

        <button
          onClick={loadInspectorData}
          disabled={loading}
          className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 transition-colors border border-slate-700 self-start md:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-indigo-400' : ''}`} />
          <span>Refresh Database Status</span>
        </button>
      </div>

      {/* 2. Connection Health Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
            Supabase Connectivity
          </div>
          <div className="flex items-center gap-2">
            <span className={`w-2.5 h-2.5 rounded-full ${health?.connected ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
            <span className="text-base font-black text-slate-900">
              {health?.databaseStatus || 'CHECKING...'}
            </span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1 font-mono truncate">
            {health?.projectUrl || 'Connecting...'}
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
            Database Latency (Ping)
          </div>
          <div className="text-2xl font-black text-slate-900 font-mono">
            {health ? `${health.latencyMs} ms` : '--'}
          </div>
          <div className="text-[11px] text-emerald-600 mt-1 font-medium">
            PostgreSQL Pooler Session Active
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
            Environment Scope
          </div>
          <div className="text-base font-black text-indigo-600 font-mono">
            DEVELOPMENT
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Anon Key (Scoped RLS Active)
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
            Last Health Check
          </div>
          <div className="text-sm font-bold text-slate-800 font-mono">
            {health ? new Date(health.lastChecked).toLocaleTimeString() : '--'}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Direct Server Handshake
          </div>
        </div>
      </div>

      {/* 3. Database Table Record Overview */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-600" />
              Live PostgreSQL Table Record Counts
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Exact row counts returned by <code className="font-mono bg-slate-100 px-1 py-0.5 rounded">COUNT(*)</code> directly from PostgreSQL.
            </p>
          </div>
          <span className="text-[10px] font-mono text-slate-400 font-bold bg-slate-100 px-2 py-0.5 rounded-full">
            {tableCounts.filter(t => t.status === 'CONNECTED').length} Tables Active
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {tableCounts.map((t) => (
            <div
              key={t.table}
              className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">{t.label}</span>
                  <span
                    className={`text-[9px] font-bold px-1.5 py-0.2 rounded font-mono ${
                      t.status === 'CONNECTED'
                        ? 'bg-emerald-100 text-emerald-800'
                        : t.status === 'EMPTY'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {t.status}
                  </span>
                </div>
                <div className="text-[10px] text-slate-500 font-mono mt-0.5">{t.table}</div>
              </div>

              <div className="mt-3 flex items-baseline justify-between">
                <span className="text-2xl font-black text-slate-900 font-mono">
                  {t.count !== null ? t.count : 'N/A'}
                </span>
                <span className="text-[10px] text-slate-400">rows</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 4. Automated Persistence Verification Test */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Automated Persistence Verification Test
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Executes a live INSERT of a vehicle, re-queries it, creates a relational session, and confirms PostgreSQL foreign keys.
            </p>
          </div>

          <button
            onClick={handleRunPersistenceTest}
            disabled={isRunningTest}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 transition-colors shadow-sm shrink-0"
          >
            {isRunningTest ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            <span>{isRunningTest ? 'Executing Database Test...' : 'Run Persistence Verification Test'}</span>
          </button>
        </div>

        {testResults.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">
            Click the button above to execute the live PostgreSQL persistence test.
          </div>
        ) : (
          <div className="space-y-2">
            {testResults.map((tr, idx) => (
              <div
                key={idx}
                className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between text-xs gap-2 ${
                  tr.status === 'PASSED'
                    ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                    : 'bg-rose-50 border-rose-200 text-rose-950'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <div className="mt-0.5">
                    {tr.status === 'PASSED' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-rose-600" />
                    )}
                  </div>
                  <div>
                    <div className="font-bold text-slate-900">{tr.step}</div>
                    <div className="text-[11px] text-slate-600 mt-0.5 font-mono">{tr.details}</div>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold font-mono ${
                      tr.status === 'PASSED'
                        ? 'bg-emerald-200/80 text-emerald-800'
                        : 'bg-rose-200/80 text-rose-800'
                    }`}
                  >
                    {tr.status}
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono">
                    {new Date(tr.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 5. Record Search Verification & Recent Operations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Record Search */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Search className="w-4 h-4 text-indigo-600" />
              Live Record Lookup & Verification
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Search by Vehicle Registration, Vehicle UUID, Session UUID, or Slot Code.
            </p>
          </div>

          <form onSubmit={handleSearchRecord} className="flex gap-2">
            <input
              type="text"
              placeholder="e.g. SIM-SED-001, B1-B-01, or UUID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 font-mono"
            />
            <button
              type="submit"
              disabled={isSearching}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-colors"
            >
              {isSearching ? 'Searching...' : 'Lookup'}
            </button>
          </form>

          {searchResult && (
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-2">
              {searchResult.found ? (
                <div>
                  <div className="flex items-center justify-between text-emerald-700 font-bold mb-2">
                    <span className="flex items-center gap-1">
                      <Check className="w-4 h-4 text-emerald-600" />
                      Found in table: <code className="font-mono">{searchResult.entity}</code>
                    </span>
                    <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-mono">
                      POSTGRESQL CONFIRMED
                    </span>
                  </div>
                  <pre className="p-2.5 bg-slate-900 text-emerald-400 rounded-lg text-[10px] font-mono overflow-x-auto max-h-56">
                    {JSON.stringify(searchResult.record, null, 2)}
                  </pre>
                </div>
              ) : (
                <div className="text-slate-500 text-center py-4">
                  {searchResult.error || 'No matching record found.'}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Recent Database Operations Ledger */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Activity className="w-4 h-4 text-indigo-600" />
                Recent Database Operations Ledger
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Audit feed of INSERT, SELECT, and UPDATE queries executed by this session.
              </p>
            </div>
            <span className="text-[10px] font-mono text-slate-400 font-bold bg-slate-100 px-2 py-0.5 rounded">
              {operations.length} Recorded
            </span>
          </div>

          <div className="space-y-2 flex-1 max-h-72 overflow-y-auto">
            {operations.length === 0 ? (
              <div className="py-8 text-center text-slate-400 text-xs">
                No database operations executed in this session yet.
              </div>
            ) : (
              operations.map((op) => (
                <div
                  key={op.id}
                  className="p-2.5 bg-slate-50 rounded-xl border border-slate-100 text-xs flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-1.5 py-0.5 rounded font-mono font-bold text-[9px] ${
                        op.operation === 'INSERT'
                          ? 'bg-blue-100 text-blue-800'
                          : op.operation === 'UPDATE'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {op.operation}
                    </span>
                    <span className="font-bold text-slate-800 text-[11px]">{op.entity}</span>
                    <span className="text-slate-500 text-[10px] truncate max-w-[140px] font-mono">
                      {op.recordIdentifier}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-[9px] font-bold px-1.5 py-0.2 rounded font-mono ${
                        op.status === 'SUCCESS' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {op.status}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">
                      {new Date(op.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

      </div>
    </div>
  )
}

export default DatabaseInspectorPage

