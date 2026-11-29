import React, { useState, useEffect } from 'react'
import {
  Users,
  UserPlus,
  Shield,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Search,
  Lock,
  Building,
  Mail,
  Phone,
  Clock,
} from 'lucide-react'
import { AdminUser, AdminRole } from '@/types/admin'
import { userManagementService, InviteUserInput } from '@/services/admin/userManagementService'
import { adminAuthService } from '@/services/admin/adminAuthService'

export const UserManagementPage: React.FC = () => {
  const [users, setUsers] = useState<AdminUser[]>([])
  const [loading, setLoading] = useState<boolean>(true)
  const [searchTerm, setSearchTerm] = useState<string>('')
  const [isInviteOpen, setIsInviteOpen] = useState<boolean>(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [errorNotice, setErrorNotice] = useState<string | null>(null)

  // Invite form state
  const [inviteEmail, setInviteEmail] = useState<string>('')
  const [inviteFullName, setInviteFullName] = useState<string>('')
  const [inviteRole, setInviteRole] = useState<AdminRole>('PARKING_OPERATOR')
  const [invitePhone, setInvitePhone] = useState<string>('')

  const currentUser = adminAuthService.getCurrentUser()

  const loadUsers = async () => {
    setLoading(true)
    try {
      const list = await userManagementService.getUsers(currentUser)
      setUsers(list)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadUsers()
  }, [currentUser])

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorNotice(null)

    const res = await userManagementService.inviteUser(
      {
        email: inviteEmail,
        fullName: inviteFullName,
        role: inviteRole,
        phone: invitePhone,
        organizationId: currentUser.organizationId,
        facilityId: currentUser.facilityId,
      },
      currentUser
    )

    if (res.success && res.user) {
      setNotice(`User ${res.user.fullName} (${res.user.role}) invited successfully.`)
      setIsInviteOpen(false)
      setInviteEmail('')
      setInviteFullName('')
      setInvitePhone('')
      await loadUsers()
    } else {
      setErrorNotice(res.error || 'Failed to invite user')
    }
  }

  const handleToggleActive = async (user: AdminUser) => {
    const updated = !user.isActive
    const res = await userManagementService.setUserActiveStatus(user.id, updated, currentUser)
    if (res.success) {
      setNotice(`User ${user.fullName} is now ${updated ? 'Active' : 'Deactivated'}.`)
      await loadUsers()
    } else {
      setErrorNotice(res.error || 'Failed to update user status')
    }
  }

  const getRoleBadge = (role: AdminRole) => {
    switch (role) {
      case 'SUPER_ADMIN':
        return 'bg-purple-100 text-purple-800 border-purple-300'
      case 'ORGANIZATION_ADMIN':
        return 'bg-indigo-100 text-indigo-800 border-indigo-300'
      case 'FACILITY_ADMIN':
        return 'bg-blue-100 text-blue-800 border-blue-300'
      case 'PARKING_OPERATOR':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300'
      case 'FINANCE_USER':
        return 'bg-amber-100 text-amber-800 border-amber-300'
    }
  }

  const filteredUsers = users.filter((u) => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      return (
        u.fullName.toLowerCase().includes(term) ||
        u.email.toLowerCase().includes(term) ||
        u.role.toLowerCase().includes(term)
      )
    }
    return true
  })

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Users className="w-6 h-6 text-indigo-600" />
            User & Role-Based Access Control (RBAC)
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Manage administrative personnel, organization scopes, and role permissions with strict privilege isolation.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={loadUsers}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 text-slate-700 rounded-lg text-xs font-medium hover:bg-slate-50 shadow-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>

          <button
            onClick={() => setIsInviteOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-medium shadow-xs"
          >
            <UserPlus className="w-4 h-4" />
            Invite Admin User
          </button>
        </div>
      </div>

      {notice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-center justify-between">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            {notice}
          </span>
          <button onClick={() => setNotice(null)} className="text-emerald-600 hover:underline font-medium">
            Dismiss
          </button>
        </div>
      )}

      {errorNotice && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-center justify-between">
          <span className="flex items-center gap-2">
            <XCircle className="w-4 h-4 text-rose-600" />
            {errorNotice}
          </span>
          <button onClick={() => setErrorNotice(null)} className="text-rose-600 hover:underline font-medium">
            Dismiss
          </button>
        </div>
      )}

      {/* Current Operator Scope Info Card */}
      <div className="p-4 bg-indigo-50/60 border border-indigo-100 rounded-xl flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-indigo-600 text-white flex items-center justify-center font-bold text-sm">
            {currentUser.fullName.slice(0, 2).toUpperCase()}
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
              {currentUser.fullName}
              <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${getRoleBadge(currentUser.role)}`}>
                {currentUser.role}
              </span>
            </div>
            <div className="text-xs text-slate-500 font-mono mt-0.5">
              Email: {currentUser.email} | Scope: {currentUser.organizationId ? 'Org Scoped' : 'Global Platform'}
            </div>
          </div>
        </div>

        <div className="text-xs text-indigo-700 bg-white px-3 py-1.5 rounded-lg border border-indigo-200 font-medium">
          Least-Privilege Enforcement Active
        </div>
      </div>

      {/* User Search & Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Filter by name, email, or role..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs w-64 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div className="text-xs text-slate-500 font-mono">
            {filteredUsers.length} authorized users
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="px-4 py-3">User & Contact</th>
                <th className="px-4 py-3">Role & Permissions</th>
                <th className="px-4 py-3">Organization / Facility Scope</th>
                <th className="px-4 py-3">Account Status</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredUsers.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="px-4 py-3">
                    <div className="font-bold text-slate-900">{u.fullName}</div>
                    <div className="text-slate-500 text-[11px] font-mono flex items-center gap-1 mt-0.5">
                      <Mail className="w-3 h-3 text-slate-400" /> {u.email}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded font-bold text-[10px] border ${getRoleBadge(u.role)}`}>
                      {u.role}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600 font-mono text-[11px]">
                    {u.organizationId ? (
                      <div>Org: {u.organizationId.slice(0, 8)}...</div>
                    ) : (
                      <span className="text-purple-700 font-semibold">ALL ORGANIZATIONS</span>
                    )}
                    {u.facilityId && <div className="text-slate-400">Fac: {u.facilityId.slice(0, 8)}...</div>}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                        u.isActive
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border-rose-200'
                      }`}
                    >
                      {u.isActive ? 'Active' : 'Deactivated'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                    {new Date(u.createdAt).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button
                      onClick={() => handleToggleActive(u)}
                      disabled={u.id === currentUser.id}
                      className={`px-2.5 py-1 rounded text-[11px] font-medium border ${
                        u.isActive
                          ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                      } ${u.id === currentUser.id ? 'opacity-40 cursor-not-allowed' : ''}`}
                    >
                      {u.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Invite Modal */}
      {isInviteOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-indigo-600" />
                Invite Administrative Personnel
              </h3>
              <button onClick={() => setIsInviteOpen(false)} className="text-slate-400 hover:text-slate-600">
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleInvite} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 font-medium mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={inviteFullName}
                  onChange={(e) => setInviteFullName(e.target.value)}
                  placeholder="e.g. Rahul Sharma"
                  className="w-full border border-slate-200 rounded-lg p-2 focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-medium mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="e.g. rahul@parkiq.com"
                  className="w-full border border-slate-200 rounded-lg p-2 focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-medium mb-1">Assigned Role</label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as AdminRole)}
                  className="w-full border border-slate-200 rounded-lg p-2 bg-slate-50 font-medium"
                >
                  <option value="PARKING_OPERATOR">Parking Operator (Booth & Exceptions)</option>
                  <option value="FINANCE_USER">Finance / Accounts User</option>
                  <option value="FACILITY_ADMIN">Mall / Facility Admin</option>
                  {currentUser.role === 'SUPER_ADMIN' && (
                    <>
                      <option value="ORGANIZATION_ADMIN">Organization Admin</option>
                      <option value="SUPER_ADMIN">Super Admin (Global Platform)</option>
                    </>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-medium mb-1">Phone Number (Optional)</label>
                <input
                  type="tel"
                  value={invitePhone}
                  onChange={(e) => setInvitePhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full border border-slate-200 rounded-lg p-2"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsInviteOpen(false)}
                  className="px-3 py-1.5 text-slate-600 hover:bg-slate-100 rounded-lg font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-medium shadow-xs"
                >
                  Send Invitation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

