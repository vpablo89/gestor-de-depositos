"use client";

import { useEffect, useMemo, useState } from "react";
import {
  buildCategoryTree,
  categoryBrowseRoots,
  categorySegments,
  findCategoryNode,
  foldCategory,
  formatCategoryPath,
} from "@/lib/categories";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function CategoryPicker({
  id,
  categories = [],
  value,
  onChange,
}: {
  id: string;
  categories?: string[];
  value: string;
  onChange: (value: string) => void;
}) {
  const tree = useMemo(() => buildCategoryTree(categories), [categories]);
  const roots = categoryBrowseRoots(tree);
  const selected = categorySegments(value);
  const known = !value || findCategoryNode(tree, selected) != null;
  const [custom, setCustom] = useState(false);

  useEffect(() => {
    if (!value) setCustom(false);
    else if (!known) setCustom(true);
  }, [known, value]);

  const levels = useMemo(() => {
    const result: Array<{ label: string; options: string[]; value: string }> = [];
    let options = roots.map((node) => node.label);
    const prefix =
      tree.length === 1 && tree[0].children.length > 0 ? [tree[0].label] : [];
    for (let index = 0; index <= selected.length; index += 1) {
      if (options.length === 0) break;
      const currentRaw = selected[prefix.length + index] ?? "";
      const current =
        options.find(
          (option) => foldCategory(option) === foldCategory(currentRaw),
        ) ?? "";
      result.push({
        label: index === 0 ? "Rubro" : index === 1 ? "Subcategoría" : "Tipo",
        options,
        value: current,
      });
      if (!current) break;
      const node = findCategoryNode(tree, [
        ...prefix,
        ...selected.slice(prefix.length, prefix.length + index + 1),
      ]);
      options = node?.children.map((child) => child.label) ?? [];
    }
    return result;
  }, [roots, selected, tree]);

  function canonicalPath(segments: string[]) {
    const next: string[] = [];
    let level = tree;
    for (const segment of segments) {
      const node = level.find(
        (item) => foldCategory(item.label) === foldCategory(segment),
      );
      if (!node) return segments;
      next.push(node.label);
      level = node.children;
    }
    return next;
  }

  function choose(levelIndex: number, label: string) {
    const prefix =
      tree.length === 1 && tree[0].children.length > 0 ? [tree[0].label] : [];
    const next = canonicalPath([
      ...prefix,
      ...selected.slice(prefix.length, prefix.length + levelIndex),
      label,
    ]);
    onChange(formatCategoryPath(next));
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor={`${id}-level-0`}>Categoría</Label>
        <button
          type="button"
          onClick={() => {
            setCustom((current) => !current);
            if (!custom) onChange("");
          }}
          className="text-sm font-medium text-[#1f6f78] underline-offset-4 hover:underline"
        >
          {custom ? "Elegir de la lista" : "Escribir otra"}
        </button>
      </div>
      {custom ? (
        <Input
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Ferretería / Rubro / Tipo"
          required
        />
      ) : (
        <div className="grid gap-2">
          {levels.map((level, index) => (
            <select
              key={level.label}
              id={`${id}-level-${index}`}
              value={level.value}
              onChange={(event) => choose(index, event.target.value)}
              className="h-10 w-full rounded-xl border border-[#d7e4e7] bg-white px-3 text-sm"
              required={index === 0}
            >
              <option value="">
                {index === 0
                  ? "Elegí el rubro"
                  : `Elegí ${level.label.toLowerCase()}`}
              </option>
              {level.options.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          ))}
          {value ? (
            <p className="text-sm text-[#5d7479]">
              {formatCategoryPath(canonicalPath(selected))}
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
