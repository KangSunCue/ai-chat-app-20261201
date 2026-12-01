"use client";

import { useState } from "react";
import { formError, valuesToArgs, type FormField } from "@/lib/inspector-form";
import { CALL_FAILURE } from "@/lib/mcp-request";

export function useInspectorRun(fields: FormField[], execute: (args: Record<string, unknown>) => Promise<string>) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function change(next: Record<string, string>) {
    setValues(next);
    setError(null);
    setResult(null);
  }

  async function run() {
    const message = formError(fields, values);
    if (message) {
      setError(message);
      setResult(null);
      return;
    }
    setPending(true);
    setError(null);
    try {
      setResult(await execute(valuesToArgs(fields, values)));
    } catch (caught) {
      setResult(null);
      setError(caught instanceof Error ? caught.message : CALL_FAILURE);
    } finally {
      setPending(false);
    }
  }

  return { values, setValues: change, error, result, pending, run };
}
