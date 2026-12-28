import type { Config } from 'tailwindcss';

// Every color points at a CSS variable (see styles/globals.css). Switching
// theme = switching the variables, so no component needs to know the theme.
// "<alpha-value>" lets classes like bg-accent/50 still work.
const rgb = (name: string) => `rgb(var(${name}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: rgb('--c-bg'),
        surface: rgb('--c-surface'),
        'surface-2': rgb('--c-surface-2'),
        line: rgb('--c-border'),
        ink: rgb('--c-text'), // main text ("ink" avoids the clumsy text-text)
        muted: rgb('--c-muted'),
        accent: rgb('--c-accent'),
        'accent-warm': rgb('--c-accent-warm'),
        success: rgb('--c-success'),
        warning: rgb('--c-warning'),
        danger: rgb('--c-danger'),
      },
      fontFamily: {
        sans: ['"Inter Variable"', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      boxShadow: { glow: '0 0 24px rgb(var(--c-accent) / 0.25)' },
    },
  },
  plugins: [],
} satisfies Config;