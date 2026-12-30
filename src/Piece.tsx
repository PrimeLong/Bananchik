import type { Piece } from "./types";
const paths: Record<string, string> = {
  p: "M29 76 Q43 63 42 49 L35 46 35 41 42 39 A14 14 0 1 1 58 39 L65 41 65 46 58 49 Q57 63 71 76Z",
  n: "M22 77 Q24 58 46 48 L52 34 38 46 21 53 14 44 25 28 41 17 37 6 52 12 63 7 62 16 Q89 32 77 76Z M63 23Q78 39 64 62 M42 27 L34 30 40 31Z M23 42l3 -2",
  r: "M22 76L31 66 34 39 23 31V12H35V22H44V12H56V22H65V12H77V31L66 39 69 66 78 76Z M24 31H76 M34 39H66 M31 66H69",
  b: "M21 76 Q41 67 40 53 L32 50V45H39 Q21 34 50 9 Q79 34 61 45 H68V50L60 53Q59 67 79 76Z M39 45H61 M57 19L47 33",
  q: "M22 76 Q37 63 34 51 L16 21 37 36 32 14 45 29 50 9 55 29 68 14 63 36 84 21 66 51 Q63 63 78 76Z M31 46H69 M34 53H66 M31 65H69",
  k: "M21 76 Q36 65 34 52 C-7 23 35 14 47 31 L47 19 H39V13H47V5H53V13H61V19H53V31 C65 14 107 23 66 52 Q64 65 79 76Z M34 52H66 M33 59H67 M50 31Q39 42 50 52Q61 42 50 31Z",
};
export function Unit({ p }: { p: Piece }) {
  const c = p.s
    ? ["#251734", "#9165af", "#39214c", "#170f25", "#68467d"]
    : ["#947984", "#fff7df", "#fffdf3", "#d4bdad", "#fffce1"];
  return (
    <svg viewBox="0 0 100 100" className="sprite">
      <defs>
        <linearGradient id={"g" + p.s}>
          {c.map((v, i) => (
            <stop key={i} offset={i * 0.25} stopColor={v} />
          ))}
        </linearGradient>
      </defs>
      <g
        stroke={p.s ? "#d2a9eb" : "#694f55"}
        strokeWidth="1.8"
        strokeLinejoin="round"
        fill={"url(#g" + p.s + ")"}
      >
        <path d={paths[p.t]} />
        <path d="M23 74H77 L81 81 86 85V91H14V85L19 81Z M19 81H81 M14 86H86" />
        <path
          d="M50 53L56 64 50 75 44 64Z"
          stroke="#f3cb8b"
          fill={p.mods.length ? "#05faff" : p.s ? "#a766ea" : "#b98b53"}
        />
      </g>
    </svg>
  );
}
