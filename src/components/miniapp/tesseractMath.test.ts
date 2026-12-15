import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createTesseractEdges,
  createTesseractVertices,
  projectVertex4Dto3D,
} from './tesseractMath';

test('createTesseractVertices generates 16 unique hypercube vertices', () => {
  const verts = createTesseractVertices();
  assert.equal(verts.length, 16);
  const keys = new Set(verts.map((v) => `${v.x},${v.y},${v.z},${v.w}`));
  assert.equal(keys.size, 16);
  for (const v of verts) {
    assert.equal(v.x * v.x + v.y * v.y + v.z * v.z + v.w * v.w, 4);
  }
});

test('createTesseractEdges generates 32 valid hypercube edges partitioned cleanly', () => {
  const verts = createTesseractVertices();
  const edges = createTesseractEdges();
  assert.equal(edges.length, 32);

  const outer = edges.filter((e) => e.group === 'outer');
  const inner = edges.filter((e) => e.group === 'inner');
  const bridge = edges.filter((e) => e.group === 'bridge');
  assert.equal(outer.length, 12);
  assert.equal(inner.length, 12);
  assert.equal(bridge.length, 8);

  for (const edge of edges) {
    const a = verts[edge.a];
    const b = verts[edge.b];
    const diffs =
      Number(a.x !== b.x) +
      Number(a.y !== b.y) +
      Number(a.z !== b.z) +
      Number(a.w !== b.w);
    assert.equal(diffs, 1);
  }
});

test('projectVertex4Dto3D yields finite bounded coordinates across full Clifford rotation', () => {
  const verts = createTesseractVertices();
  const out = { x: 0, y: 0, z: 0 };

  for (let step = 0; step < 36; step += 1) {
    const angle = (step / 36) * Math.PI * 2;
    for (const v of verts) {
      const p = projectVertex4Dto3D(v, angle, angle * 0.65, 0, 3.25, 0.52, out);
      assert.equal(Number.isFinite(p.x), true);
      assert.equal(Number.isFinite(p.y), true);
      assert.equal(Number.isFinite(p.z), true);
      const radius = Math.hypot(p.x, p.y, p.z);
      assert.ok(radius > 0.45 && radius < 1.85, `unexpected radius ${radius}`);
    }
  }
});
