import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        bg: {
          deep: '#020617',
          surface: '#0f172a',
          card: '#0b1120',
          elevated: '#111c2e',
        },
        border: {
          deep: '#1e293b',
          strong: '#334155',
        },
        text: {
          primary: '#f1f5f9',
          dim: '#94a3b8',
        },
        accent: {
          DEFAULT: '#10b981',
          light: '#34d399',
          soft: 'rgba(16, 185, 129, 0.15)',
        },
        amber: {
          DEFAULT: '#f59e0b',
          soft: 'rgba(245, 158, 11, 0.15)',
        },
        rose: {
          DEFAULT: '#f43f5e',
          soft: 'rgba(244, 63, 94, 0.15)',
        },
        sky: {
          DEFAULT: '#0ea5e9',
          soft: 'rgba(14, 165, 233, 0.15)',
        },
      },
      borderRadius: {
        card: '4xl', // 24px
      },
      boxShadow: {
        card: '0 20px 40px -12px rgba(0, 0, 0, 0.6), 0 2px 6px -2px rgba(0, 0, 0, 0.5)',
        pop: '0 24px 48px -12px rgba(0, 0, 0, 0.8)',
      },
    },
  },
  plugins: [],
};

export default config;