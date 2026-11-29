/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#f0f5ff',
          100: '#e0ebff',
          200: '#c7dcfe',
          300: '#a4c5fd',
          400: '#7aa6fa',
          500: '#5283f5',
          600: '#3563eb',
          700: '#264dd8',
          800: '#233fae',
          900: '#1b2f7b',
          950: '#0f172a',
        },
        navy: {
          800: '#111c34',
          900: '#0b1329',
          950: '#070c1b',
        },
        slot: {
          free: '#10b981',
          'free-bg': '#ecfdf5',
          'free-border': '#a7f3d0',
          reserved: '#f59e0b',
          'reserved-bg': '#fffbeb',
          'reserved-border': '#fde68a',
          occupied: '#ef4444',
          'occupied-bg': '#fef2f2',
          'occupied-border': '#fecaca',
          releasing: '#06b6d4',
          'releasing-bg': '#ecfeff',
          'releasing-border': '#a5f3fc',
          maintenance: '#6b7280',
          'maintenance-bg': '#f3f4f6',
          'maintenance-border': '#d1d5db',
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
      },
      animation: {
        'pulse-subtle': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'ping-slow': 'ping 2s cubic-bezier(0, 0, 0.2, 1) infinite',
      }
    },
  },
  plugins: [],
}
