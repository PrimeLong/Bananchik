const marks = [
  "M50 13L87 50 50 87 13 50Z M50 30L70 50 50 70 30 50Z M50 6V94 M6 50H94",
  "M17 70L10 30 35 49 50 17 65 49 90 30 83 70Z M18 77H82 M35 60H65",
  "M29 88V55H12L50 12 88 55H71V88L50 64Z",
  "M18 36Q50 0 82 36 M18 52Q50 16 82 52 M18 68Q50 32 82 68 M18 84Q50 48 82 84",
  "M50 12V88 M27 30H73 M27 30Q0 55 27 73 M73 30Q100 55 73 73 M25 73H75",
  "M50 15V83 M17 33L83 25 M17 33L6 61H28Z M83 25L72 53H94Z M30 84H70",
  "M17 30H76L60 14 M83 70H24L40 86 M76 30L24 70",
  "M46 18C-3 3 -3 97 46 82Z M54 18C103 3 103 97 54 82Z M30 50H70",
  "M16 16L84 84 M16 84L84 16 M50 9L91 50 50 91 9 50Z",
];
export function Rune({ id }: { id: number }) {
  return (
    <svg
      viewBox="0 0 120 120"
      className="rune"
      fill="none"
      stroke="currentColor"
    >
      <g className="orbit">
        <circle cx="60" cy="60" r="54" strokeDasharray="1 4" />
        <circle cx="60" cy="60" r="50" />
        {Array.from({ length: 8 }, (_, i) => (
          <path
            key={i}
            transform={"rotate(" + i * 45 + " 60 60)"}
            d="M60 1L63 10 60 16 57 10Z"
            fill="currentColor"
          />
        ))}
      </g>
      <path
        transform="translate(10 10)"
        d={marks[id - 20]}
        strokeWidth="3"
        strokeLinejoin="round"
      />
    </svg>
  );
}
