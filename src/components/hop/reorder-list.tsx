import { Reorder, useDragControls } from "motion/react";
import { GripVertical } from "lucide-react";
import type { KeyboardEvent, ReactNode } from "react";
import { useHopSound } from "./hop-sound";

export interface ReorderListProps<T extends { id: string }> {
  items: T[];
  /** Called with the new order after a drag or a keyboard move. */
  onReorder: (items: T[]) => void;
  /** Renders one row's content. The drag handle is added for you. */
  renderItem: (item: T) => ReactNode;
  /** Name of one item for screen readers, e.g. "token". */
  itemName?: string;
  className?: string;
}

const spring = { type: "spring", bounce: 0.2, duration: 0.4 } as const;

/**
 * A list you put in your own order by dragging the handle. The row you hold
 * lifts above the rest and the others slide out of its way. Keyboard users
 * focus a handle and press Alt with the up or down arrow.
 */
export function ReorderList<T extends { id: string }>({
  items,
  onReorder,
  renderItem,
  itemName = "item",
  className = "",
}: ReorderListProps<T>) {
  const play = useHopSound();
  function move(index: number, by: number) {
    const to = index + by;
    if (to < 0 || to >= items.length) return;
    const next = [...items];
    const [moved] = next.splice(index, 1);
    next.splice(to, 0, moved);
    onReorder(next);
    play("slot");
  }

  return (
    <Reorder.Group axis="y" values={items} onReorder={(next) => {
        play("slot");
        onReorder(next);
      }} className={`flex flex-col gap-1.5 ${className}`}>
      {items.map((item, i) => (
        <Row key={item.id} item={item} label={`Move ${itemName} ${i + 1} of ${items.length}`} onMove={(by) => move(i, by)}>
          {renderItem(item)}
        </Row>
      ))}
    </Reorder.Group>
  );
}

function Row<T>({ item, label, onMove, children }: { item: T; label: string; onMove: (by: number) => void; children: ReactNode }) {
  const controls = useDragControls();

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
    e.preventDefault();
    const handle = e.currentTarget;
    onMove(e.key === "ArrowUp" ? -1 : 1);
    requestAnimationFrame(() => handle.focus());
  }

  return (
    <Reorder.Item
      value={item}
      dragListener={false}
      dragControls={controls}
      transition={spring}
      whileDrag={{ scale: 1.03, boxShadow: "0 12px 28px -12px rgba(0,0,0,0.28)", zIndex: 1 }}
      className="relative flex items-center gap-2 rounded-2xl bg-[var(--hop-surface)] py-2 pr-3 pl-1 ring-1 ring-[var(--hop-line)]"
    >
      <button
        type="button"
        aria-label={`${label}. Hold Alt and press up or down to move.`}
        onPointerDown={(e) => controls.start(e)}
        onKeyDown={onKeyDown}
        className="grid h-9 w-7 shrink-0 cursor-grab touch-pan-x place-items-center rounded-lg text-[var(--hop-ink)]/30 outline-none hover:text-[var(--hop-ink)]/60 focus-visible:ring-4 focus-visible:ring-[var(--hop-accent)]/40 active:cursor-grabbing"
      >
        <GripVertical className="size-4" />
      </button>
      <div className="min-w-0 flex-1">{children}</div>
    </Reorder.Item>
  );
}
