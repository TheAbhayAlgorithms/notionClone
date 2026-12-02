import { generateKeyBetween } from "fractional-indexing";

export interface PositionedItem {
  id: string;
  position: string;
}

export interface TreeLinkItem {
  id: string;
  parentId: string | null;
}

export interface BreadcrumbNode {
  id: string;
  title: string;
  icon: string | null;
  parentId: string | null;
}

/**
 * Compares fractional-indexing strings using exact ASCII code point order.
 * Avoids localeCompare, which orders lowercase before uppercase differently than fractional-indexing.
 */
export function compareFractionalPositions(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/**
 * Computes a new fractional-indexing position at the end of `siblings`.
 */
export function computeAppendPosition(siblings: ReadonlyArray<{ position: string }>): string {
  if (siblings.length === 0) {
    return generateKeyBetween(null, null);
  }
  const sorted = [...siblings].sort((a, b) => compareFractionalPositions(a.position, b.position));
  const last = sorted[sorted.length - 1];
  return generateKeyBetween(last?.position ?? null, null);
}

/**
 * Computes a new fractional-indexing position for `movingPageId` placed immediately
 * after `afterId` (or at the start when `afterId` is null).
 */
export function computeMovePosition(
  siblings: ReadonlyArray<PositionedItem>,
  movingPageId: string,
  afterId: string | null
): string {
  const filtered = siblings
    .filter((item) => item.id !== movingPageId)
    .sort((a, b) => compareFractionalPositions(a.position, b.position));

  if (afterId === null) {
    const first = filtered[0];
    return generateKeyBetween(null, first?.position ?? null);
  }

  const afterIndex = filtered.findIndex((item) => item.id === afterId);
  if (afterIndex === -1) {
    throw new Error(`Target sibling ${afterId} was not found in destination parent`);
  }

  const prev = filtered[afterIndex];
  const next = filtered[afterIndex + 1];
  return generateKeyBetween(prev?.position ?? null, next?.position ?? null);
}

/**
 * Returns true if moving `pageId` under `newParentId` would create a cycle
 * (moving into self or any descendant).
 */
export function wouldCreateCycle(
  pageId: string,
  newParentId: string | null,
  parentLookup: ReadonlyMap<string, string | null>
): boolean {
  if (newParentId === null) {
    return false;
  }
  if (newParentId === pageId) {
    return true;
  }

  const visited = new Set<string>();
  let current: string | null = newParentId;

  while (current !== null) {
    if (current === pageId) {
      return true;
    }
    if (visited.has(current)) {
      return true;
    }
    visited.add(current);
    current = parentLookup.get(current) ?? null;
  }

  return false;
}

/**
 * Collects `rootId` and all descendant IDs from a flat list of tree links.
 */
export function collectDescendantIds(rootId: string, nodes: ReadonlyArray<TreeLinkItem>): string[] {
  const childrenByParent = new Map<string, string[]>();
  for (const node of nodes) {
    if (node.parentId) {
      const list = childrenByParent.get(node.parentId) ?? [];
      list.push(node.id);
      childrenByParent.set(node.parentId, list);
    }
  }

  const result: string[] = [];
  const visited = new Set<string>();
  const queue: string[] = [rootId];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current)) continue;
    visited.add(current);
    result.push(current);

    const children = childrenByParent.get(current) ?? [];
    for (const childId of children) {
      if (!visited.has(childId)) {
        queue.push(childId);
      }
    }
  }

  return result;
}

/**
 * Builds an ordered breadcrumb trail from the root ancestor down to `pageId`.
 */
export function buildBreadcrumbs(
  pageId: string,
  pageMap: ReadonlyMap<string, BreadcrumbNode>
): BreadcrumbNode[] {
  const trail: BreadcrumbNode[] = [];
  const visited = new Set<string>();
  let currentId: string | null = pageId;

  while (currentId !== null) {
    if (visited.has(currentId)) break;
    visited.add(currentId);
    const node = pageMap.get(currentId);
    if (!node) break;
    trail.unshift(node);
    currentId = node.parentId;
  }

  return trail;
}
