import { CoordinateCalibration } from '@/types/digitization'

export const DEFAULT_CALIBRATION: CoordinateCalibration = {
  viewBox: '0 0 736 434',
  width: 736,
  height: 434,
  aspectRatio: 736 / 434, // ~1.695
  coordinateSystem: 'LOCAL_PIXEL_CAD',
  coordinateUnit: 'PX',
  scaleRatioMmPerPx: 34.78, // 1 px ≈ 34.78 mm (standard 144px length ≈ 5008 mm)
  origin: { x: 0, y: 0 },
}

export class CoordinateCalibrationService {
  private calibration: CoordinateCalibration

  constructor(calibration: CoordinateCalibration = DEFAULT_CALIBRATION) {
    this.calibration = { ...calibration }
  }

  getCalibration(): CoordinateCalibration {
    return { ...this.calibration }
  }

  setCalibration(calibration: Partial<CoordinateCalibration>) {
    this.calibration = { ...this.calibration, ...calibration }
  }

  /**
   * Convert pixels to real physical millimetres
   */
  pxToMm(pixels: number): number {
    return Math.round(pixels * this.calibration.scaleRatioMmPerPx)
  }

  /**
   * Convert physical millimetres to pixels
   */
  mmToPx(mm: number): number {
    return Number((mm / this.calibration.scaleRatioMmPerPx).toFixed(2))
  }

  /**
   * Convert pixels to physical metres
   */
  pxToMeters(pixels: number): number {
    return Number(((pixels * this.calibration.scaleRatioMmPerPx) / 1000).toFixed(2))
  }

  /**
   * Convert physical metres to pixels
   */
  metersToPx(meters: number): number {
    return Number(((meters * 1000) / this.calibration.scaleRatioMmPerPx).toFixed(2))
  }

  /**
   * Calculate polygon area using the Shoelace formula
   */
  calculatePolygonArea(pointsStr: string): number {
    if (!pointsStr) return 0
    const points = pointsStr
      .trim()
      .split(/\s+/)
      .map(p => {
        const [x, y] = p.split(',').map(Number)
        return { x: x || 0, y: y || 0 }
      })

    if (points.length < 3) return 0

    let area = 0
    for (let i = 0; i < points.length; i++) {
      const j = (i + 1) % points.length
      area += points[i].x * points[j].y
      area -= points[j].x * points[i].y
    }
    return Math.abs(area) / 2
  }

  /**
   * Check if two axis-aligned bounding boxes overlap
   */
  checkAabbOverlap(
    boxA: { x: number; y: number; width: number; height: number },
    boxB: { x: number; y: number; width: number; height: number },
    tolerancePx: number = 1.0
  ): boolean {
    return (
      boxA.x < boxB.x + boxB.width - tolerancePx &&
      boxA.x + boxA.width - tolerancePx > boxB.x &&
      boxA.y < boxB.y + boxB.height - tolerancePx &&
      boxA.y + boxA.height - tolerancePx > boxB.y
    )
  }
}

export const coordinateService = new CoordinateCalibrationService()

