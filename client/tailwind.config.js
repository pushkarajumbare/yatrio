/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Journey Atlas Theme Tokens (mapped to CSS variables)
        bg: 'rgb(var(--bg) / <alpha-value>)',
        surface: 'rgb(var(--surface) / <alpha-value>)',
        'surface-2': 'rgb(var(--surface-2) / <alpha-value>)',
        'surface-3': 'rgb(var(--surface-3) / <alpha-value>)',
        border: 'rgb(var(--border) / <alpha-value>)',
        'border-strong': 'rgb(var(--border-strong) / <alpha-value>)',
        'border-subtle': 'rgb(var(--border-subtle) / <alpha-value>)',

        text: 'rgb(var(--text) / <alpha-value>)',
        'text-2': 'rgb(var(--text-2) / <alpha-value>)',
        'text-3': 'rgb(var(--text-3) / <alpha-value>)',
        'text-secondary': 'rgb(var(--text-2) / <alpha-value>)',
        'text-muted': 'rgb(var(--text-3) / <alpha-value>)',

        primary: {
          DEFAULT: 'rgb(var(--primary) / <alpha-value>)',
          hover: 'rgb(var(--primary-hover) / <alpha-value>)',
          soft: 'rgb(var(--primary-soft) / <alpha-value>)',
          on: 'rgb(var(--on-primary) / <alpha-value>)',
        },
        'on-primary': 'rgb(var(--on-primary) / <alpha-value>)',
        accent: {
          DEFAULT: 'rgb(var(--accent) / <alpha-value>)',
          hover: 'rgb(var(--accent-hover) / <alpha-value>)',
          soft: 'rgb(var(--accent-soft) / <alpha-value>)',
          on: 'rgb(var(--on-accent) / <alpha-value>)',
        },
        'on-accent': 'rgb(var(--on-accent) / <alpha-value>)',
        success: 'rgb(var(--success) / <alpha-value>)',
        warning: 'rgb(var(--warning) / <alpha-value>)',
        danger: 'rgb(var(--danger) / <alpha-value>)',
        info: 'rgb(var(--info) / <alpha-value>)',

        // Multi-colour travel palette tokens
        cream: 'rgb(var(--cream) / <alpha-value>)',
        'deep-forest': 'rgb(var(--forest) / <alpha-value>)',
        emerald: {
          brand: 'rgb(var(--emerald) / <alpha-value>)',
        },
        tropical: 'rgb(var(--tropical) / <alpha-value>)',
        sky: {
          brand: 'rgb(var(--sky) / <alpha-value>)',
        },
        sunset: 'rgb(var(--sunset) / <alpha-value>)',
        golden: 'rgb(var(--golden) / <alpha-value>)',
        coral: 'rgb(var(--coral) / <alpha-value>)',

        // 3-Plan Palette Tokens
        plan: {
          classic: 'rgb(var(--plan-classic) / <alpha-value>)',
          'classic-bg': 'rgb(var(--plan-classic-bg) / <alpha-value>)',
          'classic-border': 'rgb(var(--plan-classic-border) / <alpha-value>)',
          budget: 'rgb(var(--plan-budget) / <alpha-value>)',
          'budget-bg': 'rgb(var(--plan-budget-bg) / <alpha-value>)',
          'budget-border': 'rgb(var(--plan-budget-border) / <alpha-value>)',
          comfort: 'rgb(var(--plan-comfort) / <alpha-value>)',
          'comfort-bg': 'rgb(var(--plan-comfort-bg) / <alpha-value>)',
          'comfort-border': 'rgb(var(--plan-comfort-border) / <alpha-value>)',
        },

        // Legacy semantic mappings to maintain backwards-compatibility
        forest: {
          50: 'rgb(var(--surface-2) / <alpha-value>)',
          100: 'rgb(var(--surface-2) / <alpha-value>)',
          200: 'rgb(var(--border) / <alpha-value>)',
          700: 'rgb(var(--primary) / <alpha-value>)',
          800: 'rgb(var(--primary) / <alpha-value>)',
          900: 'rgb(var(--surface) / <alpha-value>)',
          950: 'rgb(var(--bg) / <alpha-value>)',
        },
        teal: {
          400: 'rgb(var(--primary) / <alpha-value>)',
          500: 'rgb(var(--primary) / <alpha-value>)',
          600: 'rgb(var(--primary) / <alpha-value>)',
        },
        saffron: {
          400: 'rgb(var(--accent) / <alpha-value>)',
          500: 'rgb(var(--accent) / <alpha-value>)',
        },
        charcoal: {
          300: 'rgb(var(--text-3) / <alpha-value>)',
          400: 'rgb(var(--text-3) / <alpha-value>)',
          500: 'rgb(var(--text-3) / <alpha-value>)',
          600: 'rgb(var(--text-2) / <alpha-value>)',
          700: 'rgb(var(--text-2) / <alpha-value>)',
          800: 'rgb(var(--text) / <alpha-value>)',
          900: 'rgb(var(--text) / <alpha-value>)',
        },
        ivory: {
          100: 'rgb(var(--text) / <alpha-value>)',
        },
        sand: {
          100: 'rgb(var(--surface-2) / <alpha-value>)',
          200: 'rgb(var(--border) / <alpha-value>)',
          300: 'rgb(var(--border) / <alpha-value>)',
        },
        earth: {
          800: 'rgb(var(--border) / <alpha-value>)',
          900: 'rgb(var(--surface) / <alpha-value>)',
          950: 'rgb(var(--bg) / <alpha-value>)',
        },
        mountain: {
          700: 'rgb(var(--primary) / <alpha-value>)',
          800: 'rgb(var(--primary) / <alpha-value>)',
          950: 'rgb(var(--text) / <alpha-value>)',
        },
        terracotta: {
          400: 'rgb(var(--accent) / <alpha-value>)',
          500: 'rgb(var(--accent) / <alpha-value>)',
          600: 'rgb(var(--accent-hover) / <alpha-value>)',
        },
      },
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'Noto Sans Devanagari', 'sans-serif'],
        display: ['Fraunces', 'Outfit', 'Plus Jakarta Sans', 'Noto Sans Devanagari', 'Georgia', 'serif'],
        ui: ['Outfit', 'Plus Jakarta Sans', 'Inter', 'Noto Sans Devanagari', 'sans-serif'],
        quote: ['Fraunces', 'Cormorant Garamond', 'Georgia', 'serif'],
        editorial: ['Fraunces', 'Cormorant Garamond', 'Outfit', 'serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      borderRadius: {
        'control': '10px',
        'card': '16px',
        'panel': '24px',
        'sm': '6px',
        'md': '10px',
        'lg': '16px',
        'xl': '20px',
        '2xl': '16px',
        '3xl': '24px',
        'full': '9999px',
      },
      boxShadow: {
        '1': 'var(--shadow-1)',
        '2': 'var(--shadow-2)',
        '3': 'var(--shadow-3)',
        'elevation-sm': 'var(--shadow-1)',
        'elevation-md': 'var(--shadow-2)',
        'elevation-lg': 'var(--shadow-3)',
        'glow-primary': '0 0 0 3px rgb(var(--primary) / 0.18), 0 12px 28px -4px rgb(var(--primary) / 0.28)',
        'glow-accent': '0 0 0 3px rgb(var(--accent) / 0.18), 0 12px 28px -4px rgb(var(--accent) / 0.25)',
        'glow-terracotta': '0 0 0 3px rgb(var(--accent) / 0.18), 0 12px 28px -4px rgb(var(--accent) / 0.25)',
      },
      zIndex: {
        '0': '0',
        '10': '10',
        '40': '40',
        '50': '50',
        '60': '60',
        '70': '70',
        '80': '80',
        '90': '90',
        'base': '0',
        'sticky': '10',
        'navbar': '40',
        'dropdown': '50',
        'drawer': '60',
        'modal': '70',
        'toast': '80',
        'tooltip': '90',
      },
      transitionDuration: {
        '150': '150ms',
        '250': '250ms',
        '450': '450ms',
      }
    },
  },
  plugins: [],
}
