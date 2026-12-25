const config = {
  plugins: {
    '@tailwindcss/postcss': {
      config: {
        theme: {
          extend: {
            colors: {
              bg: {
                deep: '#020617',
                surface: '#0f172a',
                card: '#0b1120',
              },
              border: {
                deep: '#1e293b',
                strong: '#334155',
              },
              text: {
                primary: '#f1f5f9',
                dim: '#94a3b8',
              },
              accent: '#10b981',
              accentSoft: 'rgba(16, 185, 129, 0.15)',
            },
            borderRadius: {
              card: '20px',
            },
            boxShadow: {
              card: '0 20px 40px -12px rgba(0, 0, 0, 0.6), 0 2px 6px -2px rgba(0, 0, 0, 0.5)',
              pop: '0 24px 48px -12px rgba(0, 0, 0, 0.8)',
            },
          },
        },
      },
    },
  },
};

export default config;