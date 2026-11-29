// Interleaved vertex: position(3f) + normal(3f) + uv(2f) + color(4f) = 12 floats = 48 bytes
const STRIDE = 12 * 4;
const OFFSETS = { position: 0, normal: 3 * 4, uv: 6 * 4, color: 8 * 4 };

function buildMesh(gl, vertices, normals, uvs, colors, indices) {
  const vCount = vertices.length / 3;
  const data = new Float32Array(vCount * 12);
  for (let i = 0; i < vCount; i++) {
    const off = i * 12;
    data[off]     = vertices[i * 3];     data[off + 1] = vertices[i * 3 + 1];   data[off + 2] = vertices[i * 3 + 2];
    data[off + 3] = normals[i * 3];       data[off + 4] = normals[i * 3 + 1];     data[off + 5] = normals[i * 3 + 2];
    data[off + 6] = uvs[i * 2] ?? 0;      data[off + 7] = uvs[i * 2 + 1] ?? 0;
    data[off + 8] = colors[i * 4] ?? 1;   data[off + 9] = colors[i * 4 + 1] ?? 1;
    data[off + 10]= colors[i * 4 + 2] ?? 1;data[off + 11]= colors[i * 4 + 3] ?? 1;
  }
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  const ibo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(indices), gl.STATIC_DRAW);
  return { vbo, ibo, vertexCount: vCount, indexCount: indices.length, stride: STRIDE, offsets: OFFSETS };
}

function addQuad(verts, norms, uvs, cols, idx, v0, v1, v2, v3, n, c) {
  const base = verts.length / 3;
  for (const v of [v0, v1, v2, v3]) verts.push(v[0], v[1], v[2]);
  for (const v of [v0, v1, v2, v3]) {
    norms.push(n[0], n[1], n[2]);
    uvs.push(0, 0);
    cols.push(c[0], c[1], c[2], 1);
  }
  idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

export function createBox(gl, w = 1, h = 1, d = 1, color = [1, 1, 1]) {
  const hw = w / 2, hh = h / 2, hd = d / 2;
  const V = [], N = [], UV = [], C = [], I = [];
  // +Z / -Z / +X / -X / +Y / -Y
  addQuad(V, N, UV, C, I, [-hw,-hh,hd],[hw,-hh,hd],[hw,hh,hd],[-hw,hh,hd], [0,0,1], color);
  addQuad(V, N, UV, C, I, [hw,-hh,-hd],[-hw,-hh,-hd],[-hw,hh,-hd],[hw,hh,-hd], [0,0,-1], color.map(c => c * 0.85));
  addQuad(V, N, UV, C, I, [hw,-hh,hd],[hw,hh,hd],[hw,hh,-hd],[hw,-hh,-hd], [1,0,0], color.map(c => c * 0.9));
  addQuad(V, N, UV, C, I, [-hw,-hh,-hd],[-hw,hh,-hd],[-hw,hh,hd],[-hw,-hh,hd], [-1,0,0], color.map(c => c * 0.9));
  addQuad(V, N, UV, C, I, [-hw,hh,hd],[hw,hh,hd],[hw,hh,-hd],[-hw,hh,-hd], [0,1,0], color.map(c => c * 1.1));
  addQuad(V, N, UV, C, I, [-hw,-hh,-hd],[hw,-hh,-hd],[hw,-hh,hd],[-hw,-hh,hd], [0,-1,0], color.map(c => c * 0.7));
  return buildMesh(gl, V, N, UV, C, I);
}

export function createGround(gl, size = 20, color = [0.18, 0.18, 0.22]) {
  const hw = size / 2;
  const V = [], N = [], UV = [], C = [], I = [];
  addQuad(V, N, UV, C, I,
    [-hw,0,-hw],[hw,0,-hw],[hw,0,hw],[-hw,0,hw],
    [0,1,0], color);
  return buildMesh(gl, V, N, UV, C, I);
}

export function createCylinder(gl, radius = 0.5, height = 1, segments = 12, color = [1,1,1]) {
  const V = [], N = [], UV = [], C = [], I = [];
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = ((i + 1) / segments) * Math.PI * 2;
    const x0 = Math.cos(a0) * radius, z0 = Math.sin(a0) * radius;
    const x1 = Math.cos(a1) * radius, z1 = Math.sin(a1) * radius;
    const nx0 = Math.cos(a0), nz0 = Math.sin(a0);
    const nx1 = Math.cos(a1), nz1 = Math.sin(a1);
    addQuad(V, N, UV, C, I,
      [x0,-height/2,z0],[x1,-height/2,z1],[x1,height/2,z1],[x0,height/2,z0],
      [(nx0+nx1)/2, 0, (nz0+nz1)/2],
      color.map(c => c * (0.85 + 0.15 * Math.cos(a0)))
    );
  }
  // Top cap
  const center = V.length / 3;
  V.push(0, height/2, 0); N.push(0,1,0); UV.push(0,0); C.push(...color,1);
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const vi = center + 1 + i;
    V.push(Math.cos(a) * radius, height/2, Math.sin(a) * radius);
    N.push(0,1,0); UV.push(0,0); C.push(...color,1);
    if (i > 0) I.push(center, vi, vi - 1);
  }
  if (segments > 2) I.push(center, center + segments, center + segments - 1);
  return buildMesh(gl, V, N, UV, C, I);
}

export function createSword(gl) {
  const V = [], N = [], UV = [], C = [], I = [];
  const silver = [0.75, 0.8, 0.88];
  const darkSilver = [0.55, 0.58, 0.65];
  const guard = [0.45, 0.5, 0.55];
  const hilt = [0.3, 0.22, 0.15];

  // Blade (two elongated quads on top and bottom)
  addQuad(V, N, UV, C, I,
    [-0.03, 0, 0.85],[0.03, 0, 0.85],[0.03, 0, -0.05],[-0.03, 0, -0.05],
    [0, 0, 1], silver);
  addQuad(V, N, UV, C, I,
    [0.03, 0, 0.85],[-0.03, 0, 0.85],[-0.03, 0, -0.05],[0.03, 0, -0.05],
    [0, 0, -1], darkSilver);
  // Blade edges
  addQuad(V, N, UV, C, I,
    [0.03, 0, 0.85],[-0.03, 0, 0.85],[-0.03, 0.015, -0.05],[0.03, 0.015, -0.05],
    [0, 1, 0], silver);
  addQuad(V, N, UV, C, I,
    [-0.03, 0, 0.85],[0.03, 0, 0.85],[0.03, -0.015, -0.05],[-0.03, -0.015, -0.05],
    [0, -1, 0], darkSilver);

  // Guard
  addQuad(V, N, UV, C, I,
    [-0.12, 0, -0.08],[0.12, 0, -0.08],[0.12, 0, 0.04],[-0.12, 0, 0.04],
    [0, 0, 1], guard);
  addQuad(V, N, UV, C, I,
    [0.12, 0, -0.08],[-0.12, 0, -0.08],[-0.12, 0, 0.04],[0.12, 0, 0.04],
    [0, 0, -1], guard.map(c => c * 0.8));

  // Hilt
  addQuad(V, N, UV, C, I,
    [-0.025, 0, -0.1],[0.025, 0, -0.1],[0.025, 0, -0.28],[-0.025, 0, -0.28],
    [0, 0, 1], hilt);
  addQuad(V, N, UV, C, I,
    [0.025, 0, -0.1],[-0.025, 0, -0.1],[-0.025, 0, -0.28],[0.025, 0, -0.28],
    [0, 0, -1], hilt.map(c => c * 0.7));

  return buildMesh(gl, V, N, UV, C, I);
}

export function createWall(gl, length = 20, height = 1, color = [0.25, 0.25, 0.35]) {
  const hl = length / 2;
  const V = [], N = [], UV = [], C = [], I = [];
  addQuad(V, N, UV, C, I,
    [-hl, 0, 0],[hl, 0, 0],[hl, height, 0],[-hl, height, 0],
    [0, 0, 1], color);
  addQuad(V, N, UV, C, I,
    [hl, 0, 0],[-hl, 0, 0],[-hl, height, 0],[hl, height, 0],
    [0, 0, -1], color.map(c => c * 0.8));
  return buildMesh(gl, V, N, UV, C, I);
}
