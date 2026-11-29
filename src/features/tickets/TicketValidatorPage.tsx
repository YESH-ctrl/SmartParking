import React, { useState, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { secureTicketService } from '@/services/tickets/secureTicketService'
import { TicketValidationResult } from '@/types/entry'
import {
  ShieldCheck,
  QrCode,
  Search,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Car,
  Clock,
  Compass,
  FileText,
  KeyRound,
  RotateCcw,
} from 'lucide-react'

export const TicketValidatorPage: React.FC = () => {
  const [searchParams] = useSearchParams()
  const [ticketRef, setTicketRef] = useState<string>('')
  const [tokenInput, setTokenInput] = useState<string>('')
  const [validationResult, setValidationResult] = useState<TicketValidationResult | null>(null)
  const [isValidating, setIsValidating] = useState<boolean>(false)
  const [actionMessage, setActionMessage] = useState<string | null>(null)

  // Auto-fill from URL params if present (e.g. /validator?ref=TKT-2026-XXXX&token=YYYY)
  useEffect(() => {
    const urlRef = searchParams.get('ref')
    const urlToken = searchParams.get('token')
    if (urlRef) setTicketRef(urlRef)
    if (urlToken) setTokenInput(urlToken)

    if (urlRef && urlToken) {
      handleValidate(urlRef, urlToken)
    }
  }, [searchParams])

  const handleValidate = async (ref: string, token: string) => {
    if (!ref.trim() || !token.trim()) {
      setActionMessage('Please provide both Ticket Reference and Secret Validation Token.')
      return
    }

    setIsValidating(true)
    setActionMessage(null)

    try {
      const res = await secureTicketService.validateTicket(ref.trim(), token.trim())
      setValidationResult(res)
    } finally {
      setIsValidating(false)
    }
  }

  const handleRevoke = async () => {
    if (!validationResult || !validationResult.ticketReference) return
    await secureTicketService.revokeTicket(validationResult.ticketReference, 'Operator desk revocation')
    setActionMessage(`Ticket ${validationResult.ticketReference} has been revoked successfully.`)
    // Re-validate
    handleValidate(ticketRef, tokenInput)
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-indigo-600 font-semibold text-xs tracking-wider uppercase">
            <ShieldCheck className="w-4 h-4" />
            <span>Cryptographic Verification Gate</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">
            QR Parking Ticket Validator
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Verifies SHA-256 token hashes, parking session integrity, and active slot allocations without exposing private customer data.
          </p>
        </div>
      </div>

      {actionMessage && (
        <div className="p-3.5 bg-indigo-50 border border-indigo-200 text-indigo-900 rounded-xl text-xs font-semibold flex items-center justify-between">
          <span>{actionMessage}</span>
          <button onClick={() => setActionMessage(null)} className="text-indigo-600 hover:text-indigo-800">
            Dismiss
          </button>
        </div>
      )}

      {/* Verification Input Card */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-indigo-600" />
          <span>Ticket Presentation Credentials</span>
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">Ticket Reference (ID)</label>
            <div className="relative">
              <FileText className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="e.g. TKT-2026-1042"
                value={ticketRef}
                onChange={(e) => setTicketRef(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-hidden"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">Unpredictable Validation Token</label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Cryptographic raw token hex..."
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-hidden"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            onClick={() => {
              setTicketRef('')
              setTokenInput('')
              setValidationResult(null)
            }}
            className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold"
          >
            Clear
          </button>
          <button
            onClick={() => handleValidate(ticketRef, tokenInput)}
            disabled={isValidating || !ticketRef || !tokenInput}
            className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-2"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{isValidating ? 'Verifying Hash...' : 'Validate Ticket Authenticity'}</span>
          </button>
        </div>
      </div>

      {/* Validation Result Box */}
      {validationResult && (
        <div
          className={`p-6 rounded-2xl border shadow-xs space-y-4 animate-scale-up ${
            validationResult.isValid
              ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
              : 'bg-rose-50/70 border-rose-200 text-rose-950'
          }`}
        >
          <div className="flex items-center justify-between border-b pb-3 border-current/10">
            <div className="flex items-center gap-2">
              {validationResult.isValid ? (
                <CheckCircle2 className="w-6 h-6 text-emerald-600" />
              ) : (
                <XCircle className="w-6 h-6 text-rose-600" />
              )}
              <div>
                <h3 className="text-base font-bold">
                  {validationResult.isValid
                    ? 'Valid Authorized Parking Ticket'
                    : 'Ticket Validation Failed'}
                </h3>
                <span className="text-xs opacity-80 font-mono">
                  Reference: {validationResult.ticketReference}
                </span>
              </div>
            </div>

            <span
              className={`px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider ${
                validationResult.isValid
                  ? 'bg-emerald-200/60 text-emerald-900'
                  : 'bg-rose-200/60 text-rose-900'
              }`}
            >
              Status: {validationResult.ticketStatus}
            </span>
          </div>

          {validationResult.isValid ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-white/80 p-4 rounded-xl border border-emerald-100 text-xs">
              <div>
                <span className="text-slate-400 block text-[10px]">Assigned Bay:</span>
                <span className="font-mono font-bold text-slate-900 text-sm">
                  {validationResult.slotCode || 'N/A'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Vehicle Plate:</span>
                <span className="font-mono font-bold text-indigo-700 text-sm">
                  {validationResult.registrationNumber || 'N/A'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Issued At:</span>
                <span className="font-mono text-slate-700">
                  {validationResult.issuedAt ? new Date(validationResult.issuedAt).toLocaleTimeString() : 'N/A'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Session ID:</span>
                <span className="font-mono text-slate-700 text-[11px] truncate block">
                  {validationResult.sessionId || 'Active'}
                </span>
              </div>
            </div>
          ) : (
            <div className="p-3 bg-white/80 rounded-xl border border-rose-100 text-xs space-y-1">
              <span className="font-bold text-rose-800 block">Rejection Reason:</span>
              <span className="font-mono text-rose-700 font-semibold">{validationResult.rejectionReason}</span>
              <p className="text-[11px] text-slate-500 pt-1">
                The cryptographic verification failed or this ticket has been previously completed, expired, or revoked.
              </p>
            </div>
          )}

          {validationResult.isValid && (
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={handleRevoke}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs"
              >
                Revoke Ticket
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

