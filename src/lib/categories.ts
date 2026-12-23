export type CategoryNode = {
  label: string;
  path: string[];
  count: number;
  children: CategoryNode[];
};

export const PRODUCT_CATEGORIES = [
  "Tornillería",
  "Emulsiones o membranas líquidas / en pasta / fibrada",
  "Ligantes",
  "Hidrófugos",
  "Pinturas",
  "Electrodos",
  "Diluyentes",
  "Productos SIKA",
] as const;

export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export function isProductCategory(value: unknown): value is ProductCategory {
  return (
    typeof value === "string" &&
    PRODUCT_CATEGORIES.some((category) => category === value)
  );
}

export function categorySegments(category: string): string[] {
  return category
    .split("/")
    .map((part) => part.trim())
    .filter(Boolean);
}

export function foldCategory(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("es");
}

function preferredLabel(labels: Map<string, number>): string {
  return [...labels.entries()].sort((left, right) => {
    if (right[1] !== left[1]) return right[1] - left[1];
    const leftMarks = left[0].normalize("NFD").length - left[0].length;
    const rightMarks = right[0].normalize("NFD").length - right[0].length;
    return rightMarks - leftMarks || left[0].localeCompare(right[0], "es");
  })[0]?.[0] ?? "";
}

export function buildCategoryTree(categories: string[] = []): CategoryNode[] {
  type MutableNode = {
    labels: Map<string, number>;
    count: number;
    children: Map<string, MutableNode>;
  };

  const roots = new Map<string, MutableNode>();

  for (const category of categories) {
    const segments = categorySegments(category);
    let level = roots;
    for (const segment of segments) {
      const key = foldCategory(segment);
      const node = level.get(key) ?? {
        labels: new Map<string, number>(),
        count: 0,
        children: new Map<string, MutableNode>(),
      };
      node.count += 1;
      node.labels.set(segment, (node.labels.get(segment) ?? 0) + 1);
      level.set(key, node);
      level = node.children;
    }
  }

  function toNodes(level: Map<string, MutableNode>, parent: string[]): CategoryNode[] {
    return [...level.values()]
      .map((node) => {
        const label = preferredLabel(node.labels);
        const path = [...parent, label];
        return {
          label,
          path,
          count: node.count,
          children: toNodes(node.children, path),
        };
      })
      .sort((left, right) => left.label.localeCompare(right.label, "es"));
  }

  return toNodes(roots, []);
}

export function categoryBrowseRoots(tree: CategoryNode[]): CategoryNode[] {
  if (tree.length === 1 && tree[0].children.length > 0) return tree[0].children;
  return tree;
}

export function findCategoryNode(
  tree: CategoryNode[],
  path: string[],
): CategoryNode | null {
  let level = tree;
  let found: CategoryNode | null = null;
  for (const part of path) {
    found =
      level.find((node) => foldCategory(node.label) === foldCategory(part)) ??
      null;
    if (!found) return null;
    level = found.children;
  }
  return found;
}

export function formatCategoryPath(path: string[]): string {
  return path.join(" / ");
}
