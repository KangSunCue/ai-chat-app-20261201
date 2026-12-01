import type { ReactNode } from "react";
import { cn } from "cn";

export function TesterSplit({ list, children }: { list: ReactNode; children: ReactNode }) {
  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden md:flex-row">
      {list}
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 pb-8">{children}</div>
    </div>
  );
}

export function InspectorList({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="max-h-52 min-h-0 shrink-0 overflow-y-auto border-b border-border md:h-full md:max-h-none md:w-64 md:border-r md:border-b-0">
      <ul className="flex flex-col gap-1 p-2 pb-4" aria-label={label}>
        {children}
      </ul>
    </div>
  );
}

export function InspectorListItem({
  selected,
  title,
  detail,
  onClick,
}: {
  selected: boolean;
  title: string;
  detail: string;
  onClick: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        aria-pressed={selected}
        onClick={onClick}
        className={cn(
          "w-full rounded-lg px-2.5 py-2 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
          selected && "bg-muted",
        )}
      >
        <span className="block truncate text-sm font-medium">{title}</span>
        <span className="mt-0.5 block truncate text-xs text-muted-foreground">{detail}</span>
      </button>
    </li>
  );
}
