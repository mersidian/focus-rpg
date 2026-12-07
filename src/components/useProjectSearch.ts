"use client";

import { useState } from "react";

/**
 * The search over a project picker: the report card and the log's correction
 * share it, so both narrow the same way.
 *
 * The search narrows the chips and nothing else: it never changes which
 * project is chosen on its own. The chosen one stays on screen whatever the
 * query, so the row always shows what the save is about to log to.
 */
export function useProjectSearch<P extends { id: string; name: string }>(
  projects: P[],
  chosenId: string | null,
) {
  const [query, setQuery] = useState("");
  const trimmed = query.trim();
  const needle = trimmed.toLowerCase();
  const matches = needle
    ? projects.filter((p) => p.name.toLowerCase().includes(needle))
    : projects;
  const shown =
    chosenId && !matches.some((p) => p.id === chosenId)
      ? [...projects.filter((p) => p.id === chosenId), ...matches]
      : matches;
  /** A query that names no project: the picker offers to create it. */
  const unmatched = needle && matches.length === 0 ? trimmed : null;
  return { query, setQuery, matches, shown, unmatched };
}
