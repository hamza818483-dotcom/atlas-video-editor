export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx,js,jsx}'],
  theme: {
    extend: {
      colors: {
        primary: '#ff8a50',
        charcoal: { 900: '#101114', 800: '#14161A', 700: '#181A1F', border: '#26282E' },
        accent: { DEFAULT: '#ff8a50', hover: '#ff9d6b', pressed: '#e97543', ink: 'var(--accent-ink)' },
        app: 'var(--app-bg)',
        preview: 'var(--preview-bg)',
        timeline: 'var(--timeline-bg)',
        panel: 'var(--panel-bg)',
        toolbar: 'var(--toolbar-bg)',
        surface: {
          raised: 'var(--surface-raised)', hover: 'var(--surface-hover)',
          active: 'var(--surface-active)', disabled: 'var(--surface-disabled)',
        },
        border: {
          subtle: 'var(--border-subtle)', default: 'var(--border-default)', strong: 'var(--border-strong)',
        },
        ink: {
          primary: 'var(--text-primary)', secondary: 'var(--text-secondary)',
          muted: 'var(--text-muted)', disabled: 'var(--text-disabled)', accent: 'var(--text-on-accent)',
        },
        clip: {
          video: 'var(--clip-video)', audio: 'var(--clip-audio)', text: 'var(--clip-text)',
          image: 'var(--clip-image)', effect: 'var(--clip-effect)', adjustment: 'var(--clip-adjustment)',
          muted: 'var(--clip-muted)',
        },
      },
      fontFamily: {
        sans: ['Inter', 'Hind Siliguri', 'system-ui', 'sans-serif'],
        bangla: ['"Hind Siliguri"', 'sans-serif'],
        time: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: { popover: 'var(--shadow-popover)', modal: 'var(--shadow-modal)' },
      borderRadius: { control: '6px', input: '5px', clip: '4px' },
      transitionTimingFunction: { standard: 'var(--ease-standard)' },
    },
  },
  plugins: [],
};
