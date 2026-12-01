import type { JsonSchema, PromptArgument } from "@/lib/inspector-config";

export type FormField = {
  name: string;
  label: string;
  description?: string;
  required: boolean;
  kind: "string" | "number" | "boolean" | "enum" | "json";
  enumValues?: string[];
  multiline?: boolean;
};

const multilineNames = new Set(["text", "code", "content", "body", "prompt"]);

export function fieldsFromSchema(schema: JsonSchema): FormField[] {
  const properties = schema.properties;
  if (!properties || Object.keys(properties).length === 0) return [];
  const required = new Set(schema.required ?? []);
  return Object.entries(properties).map(([name, property]) => ({
    name,
    label: name,
    description: property.description,
    required: required.has(name),
    kind: fieldKind(property),
    enumValues: property.enum,
    multiline: property.type === "string" && multilineNames.has(name),
  }));
}

export function fieldsFromPrompt(args: PromptArgument[]): FormField[] {
  return args.map((argument) => ({
    name: argument.name,
    label: argument.name,
    description: argument.description,
    required: argument.required,
    kind: "string" as const,
    multiline: multilineNames.has(argument.name),
  }));
}

export function templateFields(uriTemplate: string): FormField[] {
  return templateNames(uriTemplate).map((name) => ({
    name,
    label: name,
    description: "URI에 들어갈 값",
    required: true,
    kind: "string" as const,
  }));
}

export function fillTemplate(uriTemplate: string, args: Record<string, unknown>): string {
  return uriTemplate.replace(/\{([a-zA-Z0-9_]+)\}/g, (token, name: string) => {
    const value = args[name];
    return typeof value === "string" ? value : token;
  });
}

export function formError(fields: FormField[], values: Record<string, string>): string | null {
  const missing = fields.filter((field) => field.required && !(values[field.name] ?? "").trim()).map((field) => field.label);
  if (missing.length > 0) return `필수 항목을 입력하세요: ${missing.join(", ")}`;

  for (const field of fields) {
    const raw = (values[field.name] ?? "").trim();
    if (!raw) continue;
    if (field.kind === "number" && Number.isNaN(Number(raw))) return `${field.label} 값은 숫자여야 합니다.`;
    if (field.kind === "json") {
      try {
        JSON.parse(raw);
      } catch {
        return `${field.label} 값이 JSON이 아닙니다.`;
      }
    }
  }
  return null;
}

export function valuesToArgs(fields: FormField[], values: Record<string, string>): Record<string, unknown> {
  const args: Record<string, unknown> = {};
  for (const field of fields) {
    const raw = (values[field.name] ?? "").trim();
    if (!raw) continue;
    if (field.kind === "number") args[field.name] = Number(raw);
    else if (field.kind === "boolean") args[field.name] = raw === "true";
    else if (field.kind === "json") args[field.name] = JSON.parse(raw) as unknown;
    else args[field.name] = raw;
  }
  return args;
}

function fieldKind(schema: JsonSchema): FormField["kind"] {
  if (schema.enum && schema.enum.length > 0) return "enum";
  if (schema.type === "number" || schema.type === "integer") return "number";
  if (schema.type === "boolean") return "boolean";
  if (schema.type === "object" || schema.type === "array") return "json";
  return "string";
}

function templateNames(uriTemplate: string): string[] {
  const names: string[] = [];
  for (const match of uriTemplate.matchAll(/\{([a-zA-Z0-9_]+)\}/g)) {
    const name = match[1];
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}
