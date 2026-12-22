type Node = { name: string; label?: string; children?: Node[] };
export type Row = {
  path: string; label: string; depth: number;
  parent?: string; end?: number; position?: number; siblings?: number;
};

export function indexRows(rows: Row[]) {
  const positions = new Map<string, number>();
  const terms = rows.map(({ path, label }, index) => {
    positions.set(path, index);
    return (path + ' ' + label).toLowerCase();
  });
  return { rows, positions, terms };
}

export function indexTree(root: Node, workspace: string) {
  const rows: Row[] = [];
  function visit(node: Node, path: string, depth: number, position: number, siblings: number, parent?: string) {
    const row: Row = { path, label: depth ? node.label || node.name : workspace, depth, position, siblings, parent };
    rows.push(row);
    const children = depth ? node.children : node.children?.filter(child => child.name !== '.trash');
    if (!children?.length) return;
    children.forEach((child, i) => visit(child, (depth ? path : '') + '/' + child.name, depth + 1, i + 1, children.length, path));
    row.end = rows.length;
  }
  visit(root, '/', 0, 1, 1);
  return indexRows(rows);
}

export function expandParents(expanded: Set<string>, path: string) {
  let index = path.lastIndexOf('/');
  while (index >= 0) {
    expanded.add(path.slice(0, index) || '/');
    if (!index) break;
    index = path.lastIndexOf('/', index - 1);
  }
}

// Descendants occupy a contiguous range in preorder. Skip a folded branch in one step.
export function treeRows(source: ReturnType<typeof indexRows>, expanded: Set<string>, filter: string) {
  if (filter) return source.rows.filter((_, i) => source.terms[i].includes(filter));
  const result: Row[] = [];
  for (let i = 0; i < source.rows.length;) {
    const row = source.rows[i];
    result.push(row);
    i = row.end && !expanded.has(row.path) ? row.end : i + 1;
  }
  return result;
}

export function visibleRange(count: number, height: number, top: number, viewport: number) {
  const block = 8;
  const first = Math.floor(top / (block * height)) * block;
  const start = Math.min(count, Math.max(0, first - block));
  return { start, end: Math.min(count, first + Math.ceil(viewport / height) + block * 2) };
}

export function revealRow(index: number, height: number, top: number, viewport: number) {
  return Math.max(0, Math.min(index * height, Math.max(top, (index + 1) * height - viewport)));
}
