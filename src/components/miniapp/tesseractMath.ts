export type TesseractEdgeGroup = 'outer' | 'inner' | 'bridge';

export interface TesseractEdge {
  a: number;
  b: number;
  group: TesseractEdgeGroup;
}

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface Vec4Tuple {
  x: number;
  y: number;
  z: number;
  w: number;
}

/**
 * Generates the 16 canonical vertices of a 4D hypercube (±1, ±1, ±1, ±1).
 */
export function createTesseractVertices(): Vec4Tuple[] {
  const vertices: Vec4Tuple[] = [];
  for (let i = 0; i < 16; i += 1) {
    vertices.push({
      x: (i & 1) !== 0 ? 1 : -1,
      y: (i & 2) !== 0 ? 1 : -1,
      z: (i & 4) !== 0 ? 1 : -1,
      w: (i & 8) !== 0 ? 1 : -1,
    });
  }
  return vertices;
}

/**
 * Generates all 32 edges of a 4D hypercube (vertex pairs differing in 1 bit),
 * grouped into outer cell (w=+1), inner cell (w=-1), and W-axis bridges.
 */
export function createTesseractEdges(): TesseractEdge[] {
  const edges: TesseractEdge[] = [];
  for (let a = 0; a < 16; a += 1) {
    for (let bit = 0; bit < 4; bit += 1) {
      const b = a ^ (1 << bit);
      if (a < b) {
        let group: TesseractEdgeGroup = 'bridge';
        if (bit < 3) {
          group = (a & 8) !== 0 ? 'outer' : 'inner';
        }
        edges.push({ a, b, group });
      }
    }
  }
  return edges;
}

/**
 * Rotates a 4D point using Clifford double-rotation planes (XW + YZ) plus optional ZW
 * and stereographically projects into 3D space.
 * Because XW + YZ preserve both (x^2 + w^2 = 2) and (y^2 + z^2 = 2), no vertex
 * ever collapses to the origin while rotating seamlessly inside-out.
 */
export function projectVertex4Dto3D(
  v: Vec4Tuple,
  xwAngle: number,
  yzAngle: number,
  zwAngle = 0,
  cameraDistance4D = 3.25,
  worldScale = 0.52,
  out: Vec3Tuple = { x: 0, y: 0, z: 0 },
): Vec3Tuple {
  const cosXW = Math.cos(xwAngle);
  const sinXW = Math.sin(xwAngle);
  const x1 = v.x * cosXW - v.w * sinXW;
  const w1 = v.x * sinXW + v.w * cosXW;

  const cosYZ = Math.cos(yzAngle);
  const sinYZ = Math.sin(yzAngle);
  const y1 = v.y * cosYZ - v.z * sinYZ;
  const z1 = v.y * sinYZ + v.z * cosYZ;

  let z2 = z1;
  let w2 = w1;
  if (zwAngle !== 0) {
    const cosZW = Math.cos(zwAngle);
    const sinZW = Math.sin(zwAngle);
    z2 = z1 * cosZW - w1 * sinZW;
    w2 = z1 * sinZW + w1 * cosZW;
  }

  const denom = Math.max(1.35, cameraDistance4D - w2);
  const perspective = (cameraDistance4D / denom) * worldScale;

  out.x = x1 * perspective;
  out.y = y1 * perspective;
  out.z = z2 * perspective;
  return out;
}
