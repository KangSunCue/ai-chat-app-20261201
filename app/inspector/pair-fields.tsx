"use client";

import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createPair, type Pair } from "@/lib/inspector-config";

type PairFieldsProps = {
  label: string;
  addLabel: string;
  hint: string;
  rows: Pair[];
  keyPlaceholder: string;
  valuePlaceholder: string;
  onChange: (rows: Pair[]) => void;
};

export function PairFields({
  label,
  addLabel,
  hint,
  rows,
  keyPlaceholder,
  valuePlaceholder,
  onChange,
}: PairFieldsProps) {
  function update(id: string, patch: Partial<Pair>) {
    onChange(rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium">{label}</p>
        <Button type="button" variant="outline" size="sm" onClick={() => onChange([...rows, createPair()])}>
          <Plus />
          {addLabel}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">{hint}</p>
      {rows.map((row) => (
        <div key={row.id} className="flex items-center gap-2">
          <Input
            aria-label={`${label} 이름`}
            placeholder={keyPlaceholder}
            value={row.key}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => update(row.id, { key: event.target.value })}
          />
          <Input
            aria-label={`${label} 값`}
            placeholder={valuePlaceholder}
            value={row.value}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => update(row.id, { value: event.target.value })}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`${label} 항목 삭제`}
            onClick={() => onChange(rows.filter((item) => item.id !== row.id))}
          >
            <Trash2 />
          </Button>
        </div>
      ))}
    </div>
  );
}
