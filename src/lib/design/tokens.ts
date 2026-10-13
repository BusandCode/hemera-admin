/**
 * Hemera Admin design tokens. Color A:
 * - neutral near-black chrome
 * - Hemera red for primary actions
 * - semantic colors for status
 */
export const colors = {
  // Chrome
  bg: '#F6F6F4',
  surface: '#FFFFFF',
  surfaceMuted: '#FAFAF8',
  chrome: '#0B1020',      // sidebar, header
  chromeHover: '#161B2E',
  chromeActive: '#1E2540',
  chromeBorder: '#1F2540',
  chromeText: '#E5E7EB',
  chromeTextMuted: '#8A90A2',

  // Brand
  primary: '#E23A2E',
  primaryHover: '#C92E23',
  primarySoft: 'rgba(226,58,46,0.08)',
  primaryBorder: 'rgba(226,58,46,0.24)',

  // Text
  textPrimary: '#0B1020',
  textSecondary: '#5F6473',
  textMuted: '#8A90A2',
  textInverse: '#FFFFFF',

  // Structure
  border: '#E5E5E0',
  borderStrong: '#D0D0C8',
  divider: 'rgba(0,0,0,0.06)',

  // Status — used for order/withdrawal/etc. badges
  status: {
    pending:    { bg: 'rgba(245,158,11,0.12)', fg: '#B25D00' },
    approved:   { bg: 'rgba(30,158,85,0.12)',  fg: '#166E3A' },
    processing: { bg: 'rgba(59,130,246,0.12)', fg: '#1D4ED8' },
    inTransit:  { bg: 'rgba(99,102,241,0.12)', fg: '#4338CA' },
    delivered:  { bg: 'rgba(30,158,85,0.12)',  fg: '#166E3A' },
    cancelled:  { bg: 'rgba(226,58,46,0.12)',  fg: '#B22B21' },
    returned:   { bg: 'rgba(120,113,108,0.14)', fg: '#57534E' },
    failed:     { bg: 'rgba(226,58,46,0.12)',  fg: '#B22B21' },
    active:     { bg: 'rgba(30,158,85,0.12)',  fg: '#166E3A' },
    expired:    { bg: 'rgba(120,113,108,0.14)', fg: '#57534E' },
  } as const,
} as const;

export const radii = {
  sm: 6,
  md: 10,
  lg: 14,
  xl: 18,
  pill: 999,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  '2xl': 32,
} as const;