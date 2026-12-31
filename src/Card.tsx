import { motion } from "motion/react";
import { cards } from "./cards";
export const hues = [
  "#ced7f4",
  "#68f1bb",
  "#68bcff",
  "#d886ff",
  "#ffca56",
  "#ff598b",
  "#6af7ee",
];
export function Card({
  id,
  i = 0,
  count = 1,
  chosen = false,
  pick,
  drop,
}: {
  id: number;
  i?: number;
  count?: number;
  chosen?: boolean;
  pick?: () => void;
  drop?: (x: number, y: number, board?: number) => void;
}) {
  const c = cards[id],
    a = i - (count - 1) / 2;
  return (
    <motion.div
      className={
        "card " +
        (id >= 23 ? "law " : id >= 20 ? "victory " : "") +
        (c.rarity === 5 ? "myth " : "") +
        (chosen ? "chosen" : "")
      }
      style={{ "--hue": hues[c.rarity], zIndex: chosen ? 30 : i + 1 } as any}
      initial={{ opacity: 0, scale: 0.6 }}
      animate={{
        opacity: 1,
        scale: chosen ? 1.1 : 1,
        rotate: chosen ? 0 : a * 8,
        y: chosen ? -15 : Math.abs(a) * 11,
      }}
      whileHover={{ scale: 1.12, y: -26, rotate: 0, zIndex: 40 }}
      drag={!!drop}
      dragSnapToOrigin
      dragMomentum={false}
      whileDrag={{ zIndex: 80, scale: 0.86, rotate: 0, opacity: 0.84 }}
      onDragStart={() =>
        document.querySelector(".hand")?.classList.add("dragging")
      }
      onDragEnd={(_, info) => {
        document.querySelector(".hand")?.classList.remove("dragging");
        const el = document
          .elementsFromPoint(info.point.x - scrollX, info.point.y - scrollY)
          .find((e) => e.hasAttribute("data-x")) as HTMLElement;
        if (el)
          drop?.(
            +el.dataset.x!,
            +el.dataset.y!,
            Number(el.closest("[data-world]")?.getAttribute("data-world") || 0),
          );
        else pick?.();
      }}
      onTap={pick}
      title={c.desc}
    >
      {id >= 20 ? (
        <div
          className="art"
          style={{
            backgroundImage: "url(/laws.webp)",
            backgroundSize: "300% 300%",
            backgroundPosition:
              ((id - 20) % 3) * 50 +
              "% " +
              Math.floor((id - 20) / 3) * 50 +
              "%",
          }}
        />
      ) : (
        <div
          className="art"
          style={{
            backgroundImage: id >= 15 ? "url(/legends.webp)" : undefined,
            backgroundSize: id >= 15 ? "300% 200%" : undefined,
            backgroundPosition:
              id >= 15
                ? (id % 3) * 50 + "% " + Math.floor((id - 15) / 3) * 100 + "%"
                : (id % 5) * 25 + "% " + Math.floor(id / 5) * 50 + "%",
          }}
        />
      )}
      <strong>{c.name}</strong>
      <small>
        {id >= 20 && id <= 22
          ? "Цель победы"
          : id === 28
            ? "Отмена закона"
            : [
                "Обычная",
                "Необычная",
                "Редкая",
                "Эпическая",
                "Легендарная",
                "Мифик",
                "Тайный закон",
              ][c.rarity]}
      </small>
      <b>✦</b>
    </motion.div>
  );
}
export function Dust({ r = 3 }: { r?: number }) {
  return (
    <div className="dust">
      {Array.from({ length: 12 + r * 13 }, (_, i) => (
        <motion.i
          key={i}
          style={{ background: hues[r], color: hues[r] }}
          animate={{
            x: Math.sin(i * 31) * (90 + i * 3),
            y: Math.cos(i * 31) * (90 + i * 3),
            opacity: [0, 1, 0],
            scale: [0, 1 + r * 0.35, 0],
          }}
          transition={{
            duration: 1 + r * 0.24,
            delay: i * 0.008,
            repeat: Infinity,
          }}
        />
      ))}
    </div>
  );
}
