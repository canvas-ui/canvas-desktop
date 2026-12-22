import test from 'node:test';
import assert from 'node:assert/strict';
import { expandParents, treeRows, indexTree, revealRow, visibleRange } from '../src/shell/tree-index.ts';

test('paths stay distinct across branches and search includes labels and full paths', () => {
  const tree = indexTree({ children: [
    { name: 'mbag', children: [{ name: 'work', label: 'Migration' }] },
    { name: 'nvidia', children: [{ name: 'work' }] },
  ] }, 'universe');
  assert.equal(tree.positions.get('/'), 0);
  assert.equal(tree.positions.get('/mbag/work'), 2);
  assert.equal(tree.positions.get('/nvidia/work'), 4);
  assert.equal(tree.terms[2], '/mbag/work migration');
  assert.equal(tree.rows[2].depth, 2);
});

test('keyboard jumps stay visible for large trees and variable viewports', () => {
  for (const height of [36,54]) for (const viewport of [120,527,900]) {
    let top = 0;
    for (const index of [0,1,16,92,100_000,99999,32,0]) {
      top = revealRow(index, height, top, viewport);
      const {start,end} = visibleRange(100001, height, top, viewport);
      assert.ok(start <= index && index < end);
      assert.ok(top <= index * height && top + viewport >= (index + 1) * height);
      assert.ok(end - start <= Math.ceil(viewport / height) + 24);
    }
  }
});

test('folding skips descendants and search and active paths reach folded children', () => {
  const tree = indexTree({children:[{name:'.trash'},{name:'work',children:[{name:'mbag',children:[{name:'issue-1234'}]}]},{name:'music'}]}, 'universe');
  const expanded = new Set(['/']);
  const paths = query => treeRows(tree, expanded, query).map(r => r.path);
  assert.deepEqual(paths(''), ['/', '/work', '/music']);
  assert.deepEqual(paths('1234'), ['/work/mbag/issue-1234']);
  expandParents(expanded, '/work/mbag/issue-1234');
  assert.deepEqual(paths(''), ['/', '/work', '/work/mbag', '/work/mbag/issue-1234', '/music']);
  expanded.delete('/work');
  assert.deepEqual(paths(''), ['/', '/work', '/music']);
  assert.equal(tree.rows[3].parent, '/work/mbag');
});
