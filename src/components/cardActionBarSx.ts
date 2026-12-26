import type { Theme } from '@mui/material'

/**
 * Over the sparkline rather than pinned to the card's bottom edge, which is
 * where the chips now sit. The chart is the one thing on the card that can
 * afford to be covered: it is the shape of the session, and the buttons are only
 * up while a fine pointer hovers the card — or, on touch, while a tap has opened
 * the bar (see TickerContainer). Never always-visible on mobile.
 *
 * Shared with the skeleton, which draws a bar of its own so a card still waiting
 * on its first message can be taken off the board.
 */
export const cardActionBarSx = {
  position: 'absolute',
  // Desktop hugs the right edge so the top-left signal badge stays hoverable
  // even on narrow 264px grid columns. Mobile cards span the full screen width
  // and open the bar only on tap, so spreading across the sparkline gives each
  // button a comfortable 44px touch target.
  top: 0,
  left: { xs: 0, sm: 'auto' },
  right: 0,
  bottom: 0,
  maxWidth: '100%',
  px: { xs: 0.5, sm: 0.75 },
  zIndex: 3,
  display: 'none',
  alignItems: 'center',
  justifyContent: { xs: 'space-evenly', sm: 'flex-end' },
  gap: { xs: 0.5, sm: 0.25 },
  // The blur alone separates the button from the sparkline behind it; the white
  // wash that used to sit here inverted badly in the dark scheme.
  backdropFilter: 'blur(2px)',
  '& .MuiIconButton-root': {
    p: { xs: 1.25, sm: 0.625 },
  },
  '& .MuiSvgIcon-root': {
    fontSize: { xs: 22, sm: 18 },
  },
} as const

/**
 * Floating pill for compact cards, which have no sparkline to sit over. An
 * opaque paper surface with the card's own hairline border keeps the buttons
 * legible over live figures on both neutral and strong-mover tinted cards.
 */
export const compactCardActionBarSx = (theme: Theme) => ({
  position: 'absolute',
  top: '50%',
  right: 10,
  transform: 'translateY(-50%)',
  maxWidth: 'calc(100% - 20px)',
  px: { xs: 0.75, sm: 0.625 },
  py: { xs: 0.5, sm: 0.375 },
  zIndex: 3,
  display: 'none',
  alignItems: 'center',
  gap: { xs: 0.5, sm: 0.125 },
  borderRadius: '10px',
  backgroundColor: theme.vars.palette.background.paper,
  border: `1px solid ${theme.vars.palette.surface.border}`,
  boxShadow: theme.vars.palette.surface.shadow,
  '& .MuiIconButton-root': {
    p: { xs: 1, sm: 0.5 },
  },
  '& .MuiSvgIcon-root': {
    fontSize: { xs: 20, sm: 18 },
  },
})

/**
 * Neutral until it is pointed at. The theme's destructive red is the same hex as
 * its price-down red, so carrying it permanently put a third red on a card that
 * is already coloured by direction; on hover it is unambiguous, because nothing
 * else on the card responds to a cursor sitting on it.
 */
export const removeButtonSx = {
  color: 'text.secondary',
  '&:hover': { color: 'error.main' },
} as const
