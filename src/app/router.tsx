import React from 'react'
import { createBrowserRouter, Outlet, useLocation } from 'react-router-dom'
import { Header } from '@/components/common/Header'
import { Sidebar } from '@/components/common/Sidebar'
import { Breadcrumbs } from '@/components/common/Breadcrumbs'

// Core Portal Views
import { AdminDashboard } from '@/features/dashboard/AdminDashboard'
import { LiveParkingMapPage } from '@/features/map/LiveParkingMapPage'
import { VehiclesAndSessionsPage } from '@/features/sessions/VehiclesAndSessionsPage'
import { EntryManagementPage } from '@/features/entry/EntryManagementPage'
import { SimulationCentrePage } from '@/features/simulation/SimulationCentrePage'
import { AlertsManagementPage } from '@/features/alerts/AlertsManagementPage'
import { ReportsPage } from '@/features/reports/ReportsPage'
import { SystemSettingsPage } from '@/features/settings/SystemSettingsPage'
import { AlgorithmTestingLabPage } from '@/features/algorithms/AlgorithmTestingLabPage'

// Customer and Merchant Portals
import { CustomerPortal } from '@/features/customer/CustomerPortal'
import { ShopkeeperPortal } from '@/features/shopkeeper/ShopkeeperPortal'

// Developer Diagnostic & Access Portals
import { DatabaseInspectorPage } from '@/features/developer/DatabaseInspectorPage'
import { DevelopmentAccessPage } from '@/features/developer/DevelopmentAccessPage'

// Platform Subsystems & Legacy Modules
import { IndoorNavigationPage } from '@/features/navigation/IndoorNavigationPage'
import { ParkingLotManagement } from '@/features/parking-management/ParkingLotManagement'
import { VehicleManagement } from '@/features/vehicle-management/VehicleManagement'
import { LiveMonitoring } from '@/features/monitoring/LiveMonitoring'
import { AnalyticsDashboard } from '@/features/analytics/AnalyticsDashboard'
import { DeviceManagement } from '@/features/devices/DeviceManagement'
import { SimulationConsole } from '@/features/simulation/SimulationConsole'
import { SlotAllocationPage } from '@/features/allocation/SlotAllocationPage'
import { ActiveSessionsPage } from '@/features/sessions/ActiveSessionsPage'
import { BlueprintManagementPage } from '@/features/blueprint/BlueprintManagementPage'
import { ANPRTestingPanel } from '@/features/anpr/ANPRTestingPanel'
import { CameraManagementPage } from '@/features/cameras/CameraManagementPage'
import { TicketValidatorPage } from '@/features/tickets/TicketValidatorPage'
import { PaymentManagementPage } from '@/features/payments/PaymentManagementPage'
import { OperationsManagementPage } from '@/features/operations/OperationsManagementPage'
import { UserManagementPage } from '@/features/users/UserManagementPage'
import { AuditLogsPage } from '@/features/audit/AuditLogsPage'
import { EntryKiosk } from '@/features/kiosk/EntryKiosk'

// Main Application Layout Shell
const AppLayout: React.FC = () => {
  const location = useLocation()

  // Customer, Shopkeeper, and Inspector can be presented in clean focus mode without admin sidebar
  const isCustomer = location.pathname.startsWith('/customer')
  const isShopkeeper = location.pathname.startsWith('/shopkeeper')
  const isStandalonePortal = isCustomer || isShopkeeper

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      <Header />

      <div className="flex-1 flex max-w-[1720px] w-full mx-auto">
        {/* Hide admin sidebar in Customer and Shopkeeper portals for clean dedicated experience */}
        {!isStandalonePortal && <Sidebar />}

        <main className={`flex-1 min-w-0 overflow-y-auto ${isStandalonePortal ? 'p-3 sm:p-6 lg:p-8' : 'p-4 sm:p-6 lg:p-8'}`}>
          {!isStandalonePortal && (
            <div className="mb-4">
              <Breadcrumbs />
            </div>
          )}
          <Outlet />
        </main>
      </div>
    </div>
  )
}

export const router = createBrowserRouter([
  // Standalone Development Login
  { path: '/dev-login', element: <DevelopmentAccessPage /> },
  { path: '/access', element: <DevelopmentAccessPage /> },

  // Shell Layout
  {
    path: '/',
    element: <AppLayout />,
    children: [
      // 1. Overview (Default Dashboard)
      { index: true, element: <AdminDashboard /> },

      // 2. Live Parking Map
      { path: 'map', element: <LiveParkingMapPage /> },
      { path: 'monitoring', element: <LiveParkingMapPage /> },

      // 3. Vehicles & Sessions
      { path: 'sessions', element: <VehiclesAndSessionsPage /> },
      { path: 'active-sessions', element: <ActiveSessionsPage /> },

      // 4. Entry Management
      { path: 'entry', element: <EntryManagementPage /> },
      { path: 'kiosk', element: <EntryManagementPage /> },

      // 5. Simulation Centre
      { path: 'simulation', element: <SimulationCentrePage /> },
      { path: 'simulator', element: <SimulationCentrePage /> },
      { path: 'algorithm-lab', element: <AlgorithmTestingLabPage /> },
      { path: 'algorithm-testing', element: <AlgorithmTestingLabPage /> },

      // 6. Incidents & Alerts
      { path: 'alerts', element: <AlertsManagementPage /> },

      // 7. Reports
      { path: 'reports', element: <ReportsPage /> },

      // 8. Settings
      { path: 'settings', element: <SystemSettingsPage /> },

      // Developer Tools
      { path: 'db-inspector', element: <DatabaseInspectorPage /> },
      { path: 'database-inspector', element: <DatabaseInspectorPage /> },

      // End-User Portals
      { path: 'customer', element: <CustomerPortal /> },
      { path: 'customer/ticket/:token', element: <CustomerPortal /> },
      { path: 'shopkeeper', element: <ShopkeeperPortal /> },
      { path: 'merchant', element: <ShopkeeperPortal /> },

      // Platform Subsystems
      { path: 'allocation', element: <SlotAllocationPage /> },
      { path: 'navigation', element: <IndoorNavigationPage /> },
      { path: 'devices', element: <CameraManagementPage /> },
      { path: 'cameras', element: <CameraManagementPage /> },
      { path: 'anpr', element: <ANPRTestingPanel /> },
      { path: 'validator', element: <TicketValidatorPage /> },
      { path: 'vehicle-management', element: <VehicleManagement /> },
      { path: 'blueprint', element: <BlueprintManagementPage /> },
      { path: 'parking-management', element: <BlueprintManagementPage /> },
      { path: 'analytics', element: <AnalyticsDashboard /> },
      { path: 'payments', element: <PaymentManagementPage /> },
      { path: 'operations', element: <OperationsManagementPage /> },
      { path: 'users', element: <UserManagementPage /> },
      { path: 'audit-logs', element: <AuditLogsPage /> },

      { path: '*', element: <AdminDashboard /> },
    ],
  },
])
