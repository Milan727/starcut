export interface Swatch { hex: string; name: string }

/** Colours for the shapes painted on the photo half. `none` leaves the photo untouched. */
export const FRAME_COLOURS: Swatch[] = [
  { hex: 'none', name: 'none' },
  { hex: '#ffffff', name: 'white' },
  { hex: '#f4df94', name: 'yellow' },
  { hex: '#a8cdf3', name: 'sky' },
  { hex: '#f1bcd3', name: 'pink' },
  { hex: '#c3e8c4', name: 'mint' },
  { hex: '#6c2350', name: 'plum' },
  { hex: '#1e2b22', name: 'forest' },
  { hex: '#3a2418', name: 'cocoa' },
  { hex: '#8e1f2c', name: 'cherry' },
  { hex: '#0c1a5e', name: 'navy' },
  { hex: '#b0582b', name: 'rust' },
  { hex: '#151515', name: 'black' },
]

export const PAPER_COLOURS: Swatch[] = [
  { hex: '#fbfaf6', name: 'white' },
  { hex: '#f2eadb', name: 'cream' },
  { hex: '#f6dbe4', name: 'pink' },
  { hex: '#f7ecc2', name: 'butter' },
  { hex: '#dce8f6', name: 'sky' },
  { hex: '#dfe8d5', name: 'sage' },
  { hex: '#e5ddf2', name: 'lilac' },
  { hex: '#f4a99b', name: 'coral' },
  { hex: '#d9443a', name: 'red' },
  { hex: '#8c2434', name: 'burgundy' },
  { hex: '#f2a35e', name: 'tangerine' },
  { hex: '#e3b33d', name: 'mustard' },
  { hex: '#9aa25c', name: 'olive' },
  { hex: '#4e9a92', name: 'teal' },
  { hex: '#6f9fd8', name: 'cornflower' },
  { hex: '#26346a', name: 'navy' },
  { hex: '#c8a67b', name: 'kraft' },
  { hex: '#7a5236', name: 'chocolate' },
  { hex: '#b8b4ad', name: 'stone' },
  { hex: '#1d1b19', name: 'black' },
]

export const TEXT_COLOURS: Swatch[] = [
  { hex: '#f4d86b', name: 'yellow' },
  { hex: '#ffffff', name: 'white' },
  { hex: '#f29bbf', name: 'pink' },
  { hex: '#7fb5ef', name: 'blue' },
  { hex: '#e2603a', name: 'orange' },
  { hex: '#d9443a', name: 'red' },
  { hex: '#8fcf8a', name: 'green' },
  { hex: '#b59be0', name: 'lavender' },
  { hex: '#3a2418', name: 'cocoa' },
  { hex: '#151515', name: 'black' },
]

export function nameOf(list: Swatch[], hex: string): string {
  return list.find((s) => s.hex.toLowerCase() === hex.toLowerCase())?.name ?? hex.toLowerCase()
}
