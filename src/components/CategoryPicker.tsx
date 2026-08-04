"use client";

import { VENUE_CATEGORIES } from "@/lib/categories";

type Props = {
  selected: string[];
  onChange: (ids: string[]) => void;
};

export function CategoryPicker({ selected, onChange }: Props) {
  function toggle(id: string) {
    if (selected.includes(id)) {
      onChange(selected.filter((x) => x !== id));
    } else {
      onChange([...selected, id]);
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      {VENUE_CATEGORIES.map((cat) => {
        const on = selected.includes(cat.id);
        return (
          <button
            key={cat.id}
            type="button"
            onClick={() => toggle(cat.id)}
            className={
              on
                ? "border border-[#1a1a1a] bg-[#f5d76e] px-3 py-1.5 text-sm font-medium text-[#1a1a1a]"
                : "border border-[#cfc8bc] bg-white/80 px-3 py-1.5 text-sm text-[#4a453c] hover:border-[#1a1a1a]"
            }
          >
            {cat.label}
          </button>
        );
      })}
    </div>
  );
}
