import { defaultTheme } from 'react-admin';

const primary = '#0B63E5';
const text = '#111827';
const divider = '#E3EAF4';

// Pale tint + dark text of the same hue. All pairs are above 4.5:1.
export const tints = {
  blue: { backgroundColor: '#E3EEFF', color: '#0A47A6' },
  green: { backgroundColor: '#DDF7E8', color: '#0B6238' },
  amber: { backgroundColor: '#FFF0D6', color: '#7A4300' },
  violet: { backgroundColor: '#EFE9FF', color: '#5230A8' },
  teal: { backgroundColor: '#DBF5F7', color: '#0A5A66' },
  grey: { backgroundColor: '#EBEFF5', color: '#45505F' },
};

const surface = { borderRadius: 16, border: `1px solid ${divider}`, boxShadow: '0 1px 2px rgba(17, 45, 90, 0.04)' };

export const theme = {
  ...defaultTheme,
  palette: {
    mode: 'light',
    primary: { main: primary },
    secondary: { main: primary },
    error: { main: '#C62828' },
    background: { default: '#F5F9FF', paper: '#FFFFFF' },
    text: { primary: text, secondary: '#4B5563' },
    divider,
  },
  shape: { borderRadius: 10 },
  typography: {
    fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    h4: { fontSize: '1.75rem', fontWeight: 700, lineHeight: 1.15, letterSpacing: '-0.02em' },
    h6: { fontSize: '1.125rem', fontWeight: 650, lineHeight: 1.3, letterSpacing: '-0.01em' },
    button: { textTransform: 'none', fontWeight: 600 },
  },
  sidebar: { width: 208, closedWidth: 56 },
  components: {
    ...defaultTheme.components,
    // Feedback is on press, below, instead of a ripple that spreads after it
    MuiButtonBase: { defaultProps: { disableRipple: true } },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: {
          transition: 'transform 100ms ease-out, background-color 150ms ease-out',
          '&:active': { transform: 'scale(0.97)' },
        },
      },
    },
    MuiChip: { styleOverrides: { root: { fontWeight: 600 } } },
    MuiCard: { defaultProps: { elevation: 0 }, styleOverrides: { root: surface } },
    MuiDialog: { styleOverrides: { root: { '& .MuiBackdrop-root': { backgroundColor: 'rgba(17, 45, 90, 0.32)' } }, paper: { borderRadius: 16 }, paperFullScreen: { borderRadius: 0 } } },
    MuiTextField: {
      ...defaultTheme.components.MuiTextField,
      defaultProps: { variant: 'outlined', margin: 'dense', size: 'small' },
    },
    MuiFormControl: { defaultProps: { variant: 'outlined', margin: 'dense', size: 'small' } },
    MuiOutlinedInput: { styleOverrides: { root: { backgroundColor: '#FFFFFF' } } },
    MuiTableCell: { styleOverrides: { root: { borderColor: divider } } },
    RaAppBar: {
      styleOverrides: {
        root: {
          '&.MuiAppBar-root': {
            color: text,
            backgroundColor: 'rgba(255, 255, 255, 0.78)',
            backdropFilter: 'blur(20px) saturate(180%)',
            boxShadow: `0 1px 0 ${divider}`,
            '@media (prefers-reduced-transparency: reduce), (prefers-contrast: more)': {
              backgroundColor: '#FFFFFF',
              backdropFilter: 'none',
            },
            '@media (prefers-contrast: more)': { boxShadow: `0 1px 0 ${text}` },
          },
        },
      },
    },
    RaLayout: {
      styleOverrides: {
        root: ({ theme: t }) => ({
          // A wide table scrolls inside its card instead of widening the page
          minWidth: 0,
          '& .RaLayout-content': {
            minWidth: 0,
            padding: t.spacing(1, 2, 12), // room below for the floating create button
            [t.breakpoints.up('md')]: { padding: t.spacing(1, 3, 4, 2) },
          },
        }),
      },
    },
    // Sticks to the bottom of the screen on phones, where it needs a surface of its own
    RaToolbar: {
      styleOverrides: {
        root: ({ theme: t }) => ({
          '&.MuiToolbar-root': {
            backgroundColor: 'transparent',
            [t.breakpoints.down('sm')]: { backgroundColor: '#FFFFFF', borderTop: `1px solid ${divider}` },
          },
        }),
      },
    },
    RaTopToolbar: { styleOverrides: { root: { '&&': { backgroundColor: 'transparent' } } } },
    RaListToolbar: { styleOverrides: { root: { '&&': { backgroundColor: 'transparent' }, paddingBottom: 12 } } },
    RaSimpleList: { styleOverrides: { root: { '& .RaSimpleList-tertiary': { opacity: 1 } } } },
    // The list shows its own error, with the reason and a way to retry (see users/index.js)
    RaError: { styleOverrides: { root: { '.RaList-main > &': { display: 'none' } } } },
    // On the dark snackbar, where the primary blue is too dim to read
    RaNotification: { styleOverrides: { root: { '& .RaNotification-undo': { color: '#8AB8FF' } } } },
    RaList: { styleOverrides: { root: { '& .RaList-main': { minWidth: 0 } } } },
    RaMenuItemLink: {
      styleOverrides: {
        root: {
          margin: '2px 8px',
          padding: '8px 12px',
          borderRadius: 10,
          fontWeight: 500,
          '&.RaMenuItemLink-active': { ...tints.blue, fontWeight: 600, '& .MuiSvgIcon-root': { color: 'inherit' } },
        },
      },
    },
    // While rows are selected, their actions take the place of the list's own
    RaBulkActionsToolbar: {
      styleOverrides: {
        root: {
          '& .RaBulkActionsToolbar-toolbar:not(.RaBulkActionsToolbar-collapsed)': {
            height: 64,
            transform: 'translateY(-72px)',
            borderRadius: 10,
          },
        },
      },
    },
    RaDatagrid: {
      styleOverrides: {
        root: {
          '& .RaDatagrid-tableWrapper': { overflowX: 'auto' },
          '& .RaDatagrid-headerCell': {
            fontSize: '0.8125rem',
            fontWeight: 600,
            letterSpacing: '0.01em',
            color: '#4B5563',
            backgroundColor: '#FAFCFF',
          },
          '& .RaDatagrid-rowCell': { paddingTop: 10, paddingBottom: 10 },
        },
      },
    },
  },
};
