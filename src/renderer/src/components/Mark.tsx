/** DeepSeek Studio mark: graphite rounded square, blue terminal chevron + cursor. */
export function Mark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
      <defs>
        <linearGradient id="mk-bg" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop stopColor="#2a2d34" />
          <stop offset="1" stopColor="#191b1f" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="46" height="46" rx="12" fill="url(#mk-bg)" stroke="#3a3e46" strokeWidth="1" />
      <path d="M15 17.5 L22 24 L15 30.5" stroke="#6689e8" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="25.5" y="28" width="9" height="3" rx="1.5" fill="#e6e8ee" />
    </svg>
  )
}
