import type { ReactNode } from 'react'

const line = (children: ReactNode) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{children}</svg>
)

export const Icon = {
  star: <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.2l2.9 6.6 7.1.6-5.4 4.7 1.6 7-6.2-3.7-6.2 3.7 1.6-7L2 9.4l7.1-.6z" /></svg>,
  download: line(<><circle cx="12" cy="12" r="9.5" /><path d="M12 7v9M8 12.5l4 4 4-4" /></>),
  flip: line(<><path d="M12 3v18" strokeDasharray="2 2.4" /><path d="M9 6H6.5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2H9M15 6h2.5a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H15" /></>),
  realign: line(<><rect x="4" y="4" width="11" height="11" rx="1.5" /><rect x="9" y="9" width="11" height="11" rx="1.5" /><path d="M4 4l16 16" /></>),
  back: line(<><circle cx="12" cy="12" r="9.5" /><path d="M16.5 12h-9M11 8l-4 4 4 4" /></>),
  chevron: line(<path d="M9 6l6 6-6 6" />),
  share: line(<><path d="M12 15V3M8 7l4-4 4 4" /><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" /></>),
  photo: line(<><rect x="3" y="4.5" width="18" height="15" rx="2.5" /><circle cx="9" cy="10" r="1.8" /><path d="M21 16l-5-5-8 8" /></>),
  frames: line(<><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><path d="M17 13.6l1 2.2 2.4.2-1.8 1.6.5 2.4-2.1-1.3-2.1 1.3.5-2.4-1.8-1.6 2.4-.2z" fill="currentColor" stroke="none" /></>),
}
