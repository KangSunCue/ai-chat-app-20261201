"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { FormField } from "@/lib/inspector-form";

const booleanItems = [
  { label: "true", value: "true" },
  { label: "false", value: "false" },
];

type SchemaFormProps = {
  idPrefix: string;
  fields: FormField[];
  values: Record<string, string>;
  onChange: (values: Record<string, string>) => void;
};

export function SchemaForm({ idPrefix, fields, values, onChange }: SchemaFormProps) {
  if (fields.length === 0) return null;

  function setValue(name: string, value: string) {
    onChange({ ...values, [name]: value });
  }

  return (
    <div className="flex flex-col gap-3">
      {fields.map((field) => {
        const id = `${idPrefix}-${field.name}`;
        return (
          <div key={field.name} className="flex flex-col gap-1.5">
            <Label htmlFor={id}>
              {field.label}
              {field.required ? <span className="text-muted-foreground">필수</span> : null}
            </Label>
            <FieldControl id={id} field={field} value={values[field.name] ?? ""} onChange={(value) => setValue(field.name, value)} />
            {field.description ? <p className="text-xs text-muted-foreground">{field.description}</p> : null}
          </div>
        );
      })}
    </div>
  );
}

function FieldControl({
  id,
  field,
  value,
  onChange,
}: {
  id: string;
  field: FormField;
  value: string;
  onChange: (value: string) => void;
}) {
  if (field.kind === "enum" || field.kind === "boolean") {
    const items = field.kind === "boolean" ? booleanItems : (field.enumValues ?? []).map((item) => ({ label: item, value: item }));
    return (
      <Select
        items={items}
        value={value || null}
        onValueChange={(next) => {
          if (typeof next === "string") onChange(next);
        }}
      >
        <SelectTrigger id={id} className="w-full">
          <SelectValue placeholder="선택" />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  if (field.multiline || field.kind === "json") {
    return (
      <Textarea
        id={id}
        value={value}
        spellCheck={false}
        placeholder={field.kind === "json" ? "{}" : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
    );
  }

  return (
    <Input
      id={id}
      type={field.kind === "number" ? "number" : "text"}
      value={value}
      spellCheck={false}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}
