export type VehicleCategory =
  | 'TWO_WHEELER'
  | 'HATCHBACK'
  | 'COMPACT_CAR'
  | 'SEDAN'
  | 'COMPACT_SUV'
  | 'MIDSIZE_SUV'
  | 'FULLSIZE_SUV'
  | 'LARGE_SUV' // alias for FULLSIZE_SUV
  | 'MUV'
  | 'VAN'
  | 'OVERSIZED'
  | 'VAN_OVERSIZED' // alias for OVERSIZED

export interface VehicleDimensions {
  length: number // meters
  width: number  // meters
  height: number // meters
}

export interface VehicleCategoryConfig {
  category: VehicleCategory
  label: string
  shortLabel: string
  description: string
  defaultDimensions: VehicleDimensions
  allowedSlotTypes: Array<'COMPACT' | 'STANDARD' | 'LARGE' | 'TWO_WHEELER' | 'OVERSIZED'>
  preferredSlotType: 'COMPACT' | 'STANDARD' | 'LARGE' | 'TWO_WHEELER' | 'OVERSIZED'
  icon: string
  examples: string
}

export type DetectionMethod = 'MANUAL' | 'ANPR' | 'AI_CLASSIFICATION'

export interface Vehicle {
  id: string
  category: VehicleCategory
  registrationNumber: string
  dimensions: VehicleDimensions
  detectedVia: DetectionMethod
  confidenceScore?: number // 0-100% for simulated AI/ANPR
  makeModel?: string
  color?: string
  entryTimestamp: string
  ownerName?: string
  ownerPhone?: string
}

export const VEHICLE_CATEGORY_CONFIGS: Record<VehicleCategory, VehicleCategoryConfig> = {
  TWO_WHEELER: {
    category: 'TWO_WHEELER',
    label: 'Two-Wheeler (Motorcycle / Scooter)',
    shortLabel: 'Two-Wheeler',
    description: 'Motorbikes, electric scooters, and mopeds',
    defaultDimensions: { length: 2.05, width: 0.85, height: 1.25 },
    allowedSlotTypes: ['TWO_WHEELER', 'COMPACT'],
    preferredSlotType: 'TWO_WHEELER',
    icon: 'Bike',
    examples: 'Honda Activa, Vespa, Royal Enfield, Ather 450X',
  },
  HATCHBACK: {
    category: 'HATCHBACK',
    label: 'Hatchback',
    shortLabel: 'Hatchback',
    description: 'Entry-level compact family hatchbacks',
    defaultDimensions: { length: 3.85, width: 1.70, height: 1.50 },
    allowedSlotTypes: ['COMPACT', 'STANDARD', 'LARGE'],
    preferredSlotType: 'COMPACT',
    icon: 'Car',
    examples: 'VW Polo, Hyundai i20, Maruti Swift, Tata Tiago',
  },
  COMPACT_CAR: {
    category: 'COMPACT_CAR',
    label: 'Compact Car',
    shortLabel: 'Compact Car',
    description: 'Small compact city cars with tight turn radius',
    defaultDimensions: { length: 3.98, width: 1.73, height: 1.52 },
    allowedSlotTypes: ['COMPACT', 'STANDARD', 'LARGE'],
    preferredSlotType: 'COMPACT',
    icon: 'Car',
    examples: 'Mini Cooper, Honda Jazz, Baleno, Fiat 500',
  },
  SEDAN: {
    category: 'SEDAN',
    label: 'Sedan',
    shortLabel: 'Sedan',
    description: 'Standard 4-door family or executive sedans',
    defaultDimensions: { length: 4.60, width: 1.80, height: 1.48 },
    allowedSlotTypes: ['STANDARD', 'LARGE'],
    preferredSlotType: 'STANDARD',
    icon: 'CarFront',
    examples: 'Honda City, BMW 3-Series, Audi A4, Skoda Slavia',
  },
  COMPACT_SUV: {
    category: 'COMPACT_SUV',
    label: 'Compact SUV',
    shortLabel: 'Compact SUV',
    description: 'Sub-4m crossovers and compact urban utility vehicles',
    defaultDimensions: { length: 4.25, width: 1.82, height: 1.62 },
    allowedSlotTypes: ['STANDARD', 'LARGE'],
    preferredSlotType: 'STANDARD',
    icon: 'Truck',
    examples: 'Hyundai Creta, Kia Seltos, VW Taigun, Brezza',
  },
  MIDSIZE_SUV: {
    category: 'MIDSIZE_SUV',
    label: 'Mid-size SUV',
    shortLabel: 'Mid-size SUV',
    description: 'Spacious 5-to-7-seater mid-tier sport utility vehicles',
    defaultDimensions: { length: 4.75, width: 1.90, height: 1.75 },
    allowedSlotTypes: ['LARGE', 'OVERSIZED', 'STANDARD'],
    preferredSlotType: 'LARGE',
    icon: 'Truck',
    examples: 'Toyota Fortuner, Mahindra XUV700, Jeep Grand Cherokee',
  },
  FULLSIZE_SUV: {
    category: 'FULLSIZE_SUV',
    label: 'Full-size SUV',
    shortLabel: 'Full-size SUV',
    description: 'Full-size luxury or heavy SUVs requiring ample clearance',
    defaultDimensions: { length: 5.15, width: 2.05, height: 1.90 },
    allowedSlotTypes: ['LARGE', 'OVERSIZED'],
    preferredSlotType: 'LARGE',
    icon: 'Shield',
    examples: 'BMW X7, Range Rover, Land Cruiser, Cadillac Escalade',
  },
  LARGE_SUV: {
    category: 'LARGE_SUV',
    label: 'Large SUV',
    shortLabel: 'Large SUV',
    description: 'Full-size luxury or heavy SUVs requiring ample clearance',
    defaultDimensions: { length: 5.10, width: 2.02, height: 1.88 },
    allowedSlotTypes: ['LARGE', 'OVERSIZED'],
    preferredSlotType: 'LARGE',
    icon: 'Shield',
    examples: 'BMW X7, Range Rover, Land Cruiser',
  },
  MUV: {
    category: 'MUV',
    label: 'Multi-Utility Vehicle (MUV)',
    shortLabel: 'MUV',
    description: 'Multi-passenger transport and family people-movers',
    defaultDimensions: { length: 4.80, width: 1.85, height: 1.80 },
    allowedSlotTypes: ['LARGE', 'OVERSIZED'],
    preferredSlotType: 'LARGE',
    icon: 'Bus',
    examples: 'Toyota Innova Crysta, Kia Carnival, Ertiga',
  },
  VAN: {
    category: 'VAN',
    label: 'Van',
    shortLabel: 'Van',
    description: 'Passenger vans, campervans, and delivery minibuses',
    defaultDimensions: { length: 5.25, width: 1.98, height: 2.05 },
    allowedSlotTypes: ['LARGE', 'OVERSIZED'],
    preferredSlotType: 'OVERSIZED',
    icon: 'Container',
    examples: 'Mercedes V-Class, Toyota HiAce, Force Urbania',
  },
  OVERSIZED: {
    category: 'OVERSIZED',
    label: 'Oversized Vehicle',
    shortLabel: 'Oversized',
    description: 'Commercial delivery vans, heavy pickups, campervans',
    defaultDimensions: { length: 5.80, width: 2.20, height: 2.30 },
    allowedSlotTypes: ['OVERSIZED'],
    preferredSlotType: 'OVERSIZED',
    icon: 'Container',
    examples: 'Mercedes Sprinter, Ford Transit, Commercial Box Van',
  },
  VAN_OVERSIZED: {
    category: 'VAN_OVERSIZED',
    label: 'Van / Oversized Delivery',
    shortLabel: 'Oversized / Van',
    description: 'Commercial delivery vans, modified pickup trucks, campervans',
    defaultDimensions: { length: 5.40, width: 2.10, height: 2.15 },
    allowedSlotTypes: ['OVERSIZED'],
    preferredSlotType: 'OVERSIZED',
    icon: 'Container',
    examples: 'Mercedes Sprinter, Ford Transit, Commercial Cargo',
  },
}
