import React from 'react'
import { EntryKiosk } from '@/features/kiosk/EntryKiosk'

/**
 * Entry Management Page
 * Physical ANPR vehicle detection, camera simulation, license plate OCR,
 * vehicle dimensional checks, instant QR ticket generation, and gate barrier control.
 */
export const EntryManagementPage: React.FC = () => {
  return <EntryKiosk />
}

export default EntryManagementPage

