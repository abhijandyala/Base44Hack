// Minimal SaaS-style marks for the demo brands (fictional). Unknown brands fall back to initials.
import { initials } from '@/lib/creatory/format'
import { cn } from '@/lib/utils'

const MARKS = {
  // Coffee bean
  brand_northwind: {
    bg: '#2B1A12',
    svg: (
      <g fill="none" stroke="#F5D9B8" strokeWidth="2.2" strokeLinecap="round">
        <ellipse cx="16" cy="16" rx="7" ry="9.5" transform="rotate(30 16 16)" />
        <path d="M12.5 9.5c3.5 3 3.5 10 7 13" />
      </g>
    ),
  },
  // Dew drop with highlight
  brand_lumen: {
    bg: '#FBE4EC',
    svg: (
      <g>
        <path d="M16 6.5c3.8 4.6 6.2 8.2 6.2 11.4a6.2 6.2 0 1 1-12.4 0c0-3.2 2.4-6.8 6.2-11.4Z" fill="#E0789E" />
        <circle cx="13.6" cy="18.4" r="1.6" fill="#FFF" opacity=".85" />
      </g>
    ),
  },
  // Twin peaks
  brand_trailhead: {
    bg: '#14382A',
    svg: (
      <g>
        <path d="M5.5 23 13 11l4 6.4L20 13l6.5 10Z" fill="#7FD4A8" />
        <path d="m13 11 2.2 3.5h-4.4Z" fill="#FFF" />
      </g>
    ),
  },
  // Paw
  brand_pixelpaws: {
    bg: '#FFF1D6',
    svg: (
      <g fill="#E58A00">
        <ellipse cx="16" cy="19.5" rx="5" ry="4.2" />
        <circle cx="10.4" cy="13.6" r="2.1" />
        <circle cx="14" cy="10.4" r="2.1" />
        <circle cx="18" cy="10.4" r="2.1" />
        <circle cx="21.6" cy="13.6" r="2.1" />
      </g>
    ),
  },
  // Pulse / bolt
  brand_fable: {
    bg: '#1E1B4B',
    svg: <path d="M4.5 17h5l2.5-6 4 11 3-8 2 3h6.5" fill="none" stroke="#A5B4FC" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />,
  },
  // Stacked coin lanes
  brand_coinlane: {
    bg: '#E0F2FE',
    svg: (
      <g fill="none" stroke="#0284C7" strokeWidth="2.4" strokeLinecap="round">
        <ellipse cx="16" cy="11" rx="7" ry="3" />
        <path d="M9 11v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5" />
        <path d="M9 16v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5" />
      </g>
    ),
  },
}

export function hasLogoMark(brandId) {
  return !!MARKS[brandId]
}

export default function BrandMark({ brand, size = 32, className }) {
  const mark = MARKS[brand?.id]
  if (!mark && brand?.logo_url) {
    return (
      <img
        src={brand.logo_url}
        alt=""
        aria-hidden
        className={cn('shrink-0 rounded-[28%] bg-white object-contain', className)}
        style={{ width: size, height: size }}
      />
    )
  }
  if (!mark) {
    return (
      <span
        aria-hidden
        className={cn('grid shrink-0 place-items-center rounded-[28%] font-semibold text-white', className)}
        style={{ width: size, height: size, background: brand?.logo_color ?? '#0A0A0A', fontSize: size * 0.4 }}
      >
        {initials(brand?.name ?? '')}
      </span>
    )
  }
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 32 32" className={cn('shrink-0 overflow-hidden rounded-[28%]', className)}>
      <rect width="32" height="32" fill={mark.bg} />
      {mark.svg}
    </svg>
  )
}
