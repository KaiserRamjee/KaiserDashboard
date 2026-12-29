const PATHS = {
  play: 'M8 5.5v13l10.5-6.5z',
  stop: 'M7 7h10v10H7z',
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  close: 'M6 6l12 12M18 6L6 18',
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  stats: 'M5 20v-8M12 20V4M19 20v-5',
  archive: 'M4 5h16v4H4zM6 9v10h12V9M10 13h4',
  sidebar: 'M4 5h16v14H4zM10 5v14',
  menu: 'M4 7h16M4 12h16M4 17h16',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  expand: 'M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7',
  shrink: 'M19 10h-5V5M14 10l6-6M5 14h5v5M10 14l-6 6',
}

export function Icon({ name, size = 18 }: { name: keyof typeof PATHS; size?: number }) {
  const solid = name === 'play' || name === 'stop'
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill={solid ? 'currentColor' : 'none'}
      stroke="currentColor" strokeWidth={solid ? 1.5 : 2} strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  )
}
