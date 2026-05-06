/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}', './public/index.html'],
  theme: {
    extend: {
      fontFamily: {
        heading: ['"Cabinet Grotesk"', '"Space Grotesk"', 'Georgia', 'serif'],
        body: ['"IBM Plex Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', '"Fira Code"', 'ui-monospace', 'monospace'],
      },
      colors: {
        klein: {
          DEFAULT: '#002FA7',
          hover: '#003BD1',
        },
        ink: {
          900: '#0F172A',
          700: '#334155',
          500: '#475569',
          400: '#64748B',
          300: '#94A3B8',
        },
        paper: {
          DEFAULT: '#F8FAFC',
          card: '#FFFFFF',
        },
        line: '#E2E8F0',
      },
      borderRadius: {
        none: '0',
        DEFAULT: '0',
        sm: '2px',
        md: '2px',
        lg: '2px',
        full: '9999px',
      },
      letterSpacing: {
        tightest: '-0.04em',
        wider: '0.15em',
        widest: '0.25em',
      },
    },
  },
  plugins: [],
};
