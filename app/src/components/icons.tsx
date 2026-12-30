const PATHS = {
  back: "M15 5l-7 7 7 7",
  mic: "M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5 11a7 7 0 0 0 14 0M12 18v3",
  text: "M5 4h14v16H5zM8.5 9h7M8.5 13h7M8.5 17h4",
  book: "M12 6c-2-1.5-5-2-8-1.5v14c3-.5 6 0 8 1.500 2-1.500 5-2 8-1.500v-14c-3-.5-6 0-8 1.500zM12 6v14",
  gear: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4",
  screen: "M3 5h18v11H3zM9 20h6M12 16v4",
  video: "M3 6h12v12H3zM15 10.500l6-3.500v10l-6-3.500z",
  inbox: "M4 13l3-8h10l3 8v6H4zM4 13h5l1.500 2.500h3L15 13h5",
  card: "M3 6h18v12H3zM3 10.500h18M7 15h3",
} as const;

export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
