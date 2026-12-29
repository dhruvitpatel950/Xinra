const paths = {
  plus: 'M9 3.75v10.5M3.75 9h10.5',
  compose: 'M8.25 3.75H5.25a1.5 1.5 0 0 0-1.5 1.5v7.5a1.5 1.5 0 0 0 1.5 1.5h7.5a1.5 1.5 0 0 0 1.5-1.5v-3M13.2 2.9a1.3 1.3 0 0 1 1.9 1.9L9.4 10.5l-2.5.6.6-2.5z',
  chevron: 'M7 5.25 10.75 9 7 12.75',
  chat: 'M3 4.5h12v8.25H8.25L5.25 15v-2.25H3z',
  costs: 'M3.75 14.25V9.75M9 14.25V3.75M14.25 14.25V7.5',
  library: 'M3.75 3h3v12h-3zM6.75 3h3v12h-3zM10.5 4.1l2.6-.7 2.6 10.9-2.6.7z',
  search: 'M8 3.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9M11.4 11.4l3.35 3.35',
  person: 'M9 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6M3.5 15c.6-2.7 2.7-4 5.5-4s4.9 1.300 5.500 4',
  theme: 'M9 2.75a6.250 6.250 0 1 0 0 12.5zM9 2.75a6.250 6.250 0 0 1 0 12.500',
  model: 'M9 2.75l1.600 4.650L15.250 9l-4.650 1.600L9 15.250l-1.600-4.650L2.750 9l4.650-1.600z',
  lock: 'M4.500 8h9v6.500h-9zM6.500 8V6a2.500 2.500 0 0 1 5 0v2',
  send: 'M9 14.25V3.75M4.5 8.25 9 3.75l4.5 4.5',
  list: 'M3 4.5h12M3 9h12M3 13.5h7.5',
  delete: 'M3.75 5.25h10.5M7.5 5.25V3h3v2.25M5.25 5.25l.75 9.75h6l.75-9.75',
  copy: 'M6.75 6.75h7.5v7.5h-7.5zM11.25 6.75v-3h-7.5v7.5h3',
  check: 'M3.75 9.5 7.25 13l7-7.5',
  again: 'M14.25 9a5.25 5.25 0 1 1-1.6-3.75M14.25 3v3h-3',
  edit: 'M3.75 14.25l.6-2.9 7.3-7.3a1.45 1.45 0 0 1 2.3 2.3l-7.3 7.3z',
  down: 'M9 3.75v10.5M4.5 9.75 9 14.25l4.5-4.5',
  more: 'M4 9h.01M9 9h.01M14 9h.01M4 9.4h.01M9 9.4h.01M14 9.4h.01',
  pin: 'M6 3h6M6.75 3v4.5L4.5 10.5h9l-2.25-3V3M9 10.5V15',
  sidebar: 'M3 3.75h12v10.5H3zM7.25 3.75v10.5',
  stop: 'M5.25 5.25h7.5v7.5h-7.5z',
}

export default function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      viewBox="0 0 18 18"
      className="size-[18px] shrink-0 fill-none stroke-current stroke-[1.35]"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  )
}
