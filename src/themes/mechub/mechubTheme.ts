import {defineTheme} from '@astryxdesign/core/theme';
import {neutralTheme} from '@astryxdesign/theme-neutral';

export const mechubTheme = defineTheme({
  name: 'mechub',
  extends: neutralTheme,

  typography: {
    scale: {base: 14, ratio: 1.18},
    body: {
      family: 'Inter',
      fallbacks: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    },
    heading: {
      family: 'Inter',
      fallbacks: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      weights: {1: 'bold', 2: 'semibold', 3: 'semibold', 4: 'semibold'},
    },
    code: {
      family: 'ui-monospace',
      fallbacks: '"SF Mono", Monaco, Consolas, monospace',
    },
  },

  tokens: {
    '--color-background-body': ['#F5F7F9', '#141920'],
    '--color-background-surface': ['#FFFFFF', '#1B222B'],
    '--color-background-card': ['#FFFFFF', '#222A35'],
    '--color-background-popover': ['#FFFFFF', '#222A35'],
    '--color-background-muted': ['#EEF3F6', '#25303D'],

    '--color-accent': ['#0B4E69', '#00C8D7'],
    '--color-on-accent': ['#FFFFFF', '#0D1821'],
    '--color-accent-muted': ['#E1F4F6', '#0F4359'],

    '--color-text-primary': ['#182028', '#F2F6F9'],
    '--color-text-secondary': ['#526272', '#9DB0C2'],
    '--color-text-disabled': ['#94A3B3', '#607285'],
    '--color-text-accent': ['#0B4E69', '#26DCE8'],

    '--color-icon-primary': ['#182028', '#E8F0F6'],
    '--color-icon-secondary': ['#5A6B7C', '#93A8BC'],
    '--color-icon-accent': ['#007D87', '#00D4E0'],

    '--color-border': ['#DDE5EC', '#2C3745'],
    '--color-border-emphasized': ['#B8C7D4', '#3E4E61'],

    '--color-overlay-hover': ['rgba(11, 59, 86, 0.05)', 'rgba(0, 212, 224, 0.10)'],
    '--color-overlay-pressed': ['rgba(11, 59, 86, 0.10)', 'rgba(0, 212, 224, 0.18)'],

    '--focus-outline-color': ['#008E9B', '#00D4E0'],

    '--color-background-teal': ['#E2F6F6', '#0D3D4A'],
    '--color-border-teal': ['#6ECED0', '#00A8B5'],
    '--color-icon-teal': ['#007A82', '#00D4E0'],
    '--color-text-teal': ['#084E57', '#7FF0F5'],

    '--color-background-cyan': ['#E0F7FA', '#0D3A4F'],
    '--color-border-cyan': ['#5AD2E0', '#00B8CC'],
    '--color-icon-cyan': ['#007C91', '#00D4E0'],
    '--color-text-cyan': ['#0B4B5F', '#8DF2FA'],

    '--color-background-yellow': ['#FEF5DF', '#3D2E0C'],
    '--color-border-yellow': ['#E6C068', '#9C7824'],
    '--color-text-yellow': ['#7A4F04', '#FAD67A'],
    '--color-warning-muted': ['#FEF5DF', '#3D2E0C'],
    '--color-on-warning-muted': ['#7A4F04', '#FAD67A'],

    '--radius-inner': '0.375rem',
    '--radius-element': '0.5rem',
    '--radius-container': '0.75rem',
    '--radius-page': '1rem',
  },

  components: {
    'app-shell-sidenav': {
      base: {
        backgroundColor: '#1B222B',
      },
    },
    'app-shell-header': {
      base: {
        backgroundColor: '#1B222B',
        color: '#F2F6F9',
        '--color-text-primary': '#F2F6F9',
        '--color-icon-primary': '#E8F0F6',
        '--color-border': '#2C3745',
      },
    },
    'side-nav': {
      base: {
        backgroundColor: 'var(--color-background-surface)',
        color: 'var(--color-text-primary)',
        borderInlineEnd: '1px solid var(--color-border)',
      },
    },
    'side-nav-item': {
      base: {
        borderRadius: 'var(--radius-element)',
      },
      selected: {
        backgroundColor: 'var(--color-accent-muted)',
        color: 'var(--color-text-primary)',
        '--color-icon-primary': 'var(--color-icon-accent)',
        '--color-icon-secondary': 'var(--color-icon-accent)',
      },
    },
    'toggle-button': {
      base: {
        borderRadius: 'var(--radius-element)',
        borderWidth: '1px',
        borderStyle: 'solid',
        borderColor: 'var(--color-border-emphasized)',
        backgroundColor: 'var(--color-background-surface)',
      },
      'isPressed:true': {
        backgroundColor: 'var(--color-accent-muted)',
        borderColor: 'var(--color-icon-accent)',
        color: 'var(--color-text-accent)',
        '--color-icon-primary': 'var(--color-icon-accent)',
        '--color-icon-secondary': 'var(--color-icon-accent)',
      },
    },
    button: {
      base: {
        borderRadius: 'var(--radius-element)',
      },
      'variant:primary': {
        backgroundColor: 'var(--color-accent)',
        color: 'var(--color-on-accent)',
      },
    },
    card: {
      base: {
        borderRadius: 'var(--radius-container)',
        borderWidth: '1px',
        borderStyle: 'solid',
        borderColor: 'var(--color-border)',
      },
    },
  },
});
