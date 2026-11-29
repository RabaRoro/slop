export class Vec3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  static zero() { return new Vec3(0, 0, 0); }
  static unitX() { return new Vec3(1, 0, 0); }
  static unitY() { return new Vec3(0, 1, 0); }
  static unitZ() { return new Vec3(0, 0, 1); }
  clone() { return new Vec3(this.x, this.y, this.z); }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
  sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
  scale(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
  dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z; }
  cross(v) {
    const x = this.y * v.z - this.z * v.y;
    const y = this.z * v.x - this.x * v.z;
    const z = this.x * v.y - this.y * v.x;
    this.x = x; this.y = y; this.z = z; return this;
  }
  length() { return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z); }
  lengthSq() { return this.x * this.x + this.y * this.y + this.z * this.z; }
  normalize() {
    const len = this.length();
    if (len > 0) this.scale(1 / len);
    return this;
  }
  lerp(v, t) {
    this.x += (v.x - this.x) * t;
    this.y += (v.y - this.y) * t;
    this.z += (v.z - this.z) * t;
    return this;
  }
  static add(a, b, out) { return (out || new Vec3()).set(a.x + b.x, a.y + b.y, a.z + b.z); }
  static sub(a, b, out) { return (out || new Vec3()).set(a.x - b.x, a.y - b.y, a.z - b.z); }
  static cross(a, b, out) {
    const o = out || new Vec3();
    o.x = a.y * b.z - a.z * b.y;
    o.y = a.z * b.x - a.x * b.z;
    o.z = a.x * b.y - a.y * b.x;
    return o;
  }
  static lerp(a, b, t, out) {
    return (out || new Vec3()).set(
      a.x + (b.x - a.x) * t,
      a.y + (b.y - a.y) * t,
      a.z + (b.z - a.z) * t
    );
  }
  static dist(a, b) {
    const dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }
}

export class Quat {
  constructor(x = 0, y = 0, z = 0, w = 1) { this.x = x; this.y = y; this.z = z; this.w = w; }
  static identity() { return new Quat(0, 0, 0, 1); }
  static fromAxisAngle(axis, angle) {
    const half = angle * 0.5;
    const s = Math.sin(half);
    return new Quat(axis.x * s, axis.y * s, axis.z * s, Math.cos(half));
  }
  static fromEuler(x, y, z) {
    const cx = Math.cos(x * 0.5), sx = Math.sin(x * 0.5);
    const cy = Math.cos(y * 0.5), sy = Math.sin(y * 0.5);
    const cz = Math.cos(z * 0.5), sz = Math.sin(z * 0.5);
    return new Quat(
      sx * cy * cz + cx * sy * sz,
      cx * sy * cz - sx * cy * sz,
      cx * cy * sz - sx * sy * cz,
      cx * cy * cz + sx * sy * sz
    );
  }
  clone() { return new Quat(this.x, this.y, this.z, this.w); }
  set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; }
  normalize() {
    const len = Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z + this.w * this.w);
    if (len > 0) { this.x /= len; this.y /= len; this.z /= len; this.w /= len; }
    return this;
  }
  conjugate() { this.x = -this.x; this.y = -this.y; this.z = -this.z; return this; }
  multiply(q) {
    const ax = this.x, ay = this.y, az = this.z, aw = this.w;
    const bx = q.x, by = q.y, bz = q.z, bw = q.w;
    this.x = ax * bw + aw * bx + ay * bz - az * by;
    this.y = ay * bw + aw * by + az * bx - ax * bz;
    this.z = az * bw + aw * bz + ax * by - ay * bx;
    this.w = aw * bw - ax * bx - ay * by - az * bz;
    return this;
  }
  static multiply(a, b, out) {
    const o = out || new Quat();
    o.x = a.x * b.w + a.w * b.x + a.y * b.z - a.z * b.y;
    o.y = a.y * b.w + a.w * b.y + a.z * b.x - a.x * b.z;
    o.z = a.z * b.w + a.w * b.z + a.x * b.y - a.y * b.x;
    o.w = a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z;
    return o.normalize();
  }
  static slerp(a, b, t, out) {
    const o = out || new Quat();
    let dot = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w;
    let b2 = b;
    if (dot < 0) { dot = -dot; b2 = new Quat(-b.x, -b.y, -b.z, -b.w); }
    if (dot > 0.9995) {
      o.x = a.x + t * (b2.x - a.x);
      o.y = a.y + t * (b2.y - a.y);
      o.z = a.z + t * (b2.z - a.z);
      o.w = a.w + t * (b2.w - a.w);
      return o.normalize();
    }
    const theta = Math.acos(dot);
    const sinTheta = Math.sin(theta);
    const wa = Math.sin((1 - t) * theta) / sinTheta;
    const wb = Math.sin(t * theta) / sinTheta;
    o.x = a.x * wa + b2.x * wb;
    o.y = a.y * wa + b2.y * wb;
    o.z = a.z * wa + b2.z * wb;
    o.w = a.w * wa + b2.w * wb;
    return o.normalize();
  }
  rotateVec(v, out) {
    const qv = new Quat(v.x, v.y, v.z, 0);
    const q1 = Quat.multiply(this, qv);
    const result = Quat.multiply(q1, this.clone().conjugate());
    return (out || new Vec3()).set(result.x, result.y, result.z);
  }
  toMat4(out) {
    const m = out || new Float32Array(16);
    const x2 = this.x + this.x, y2 = this.y + this.y, z2 = this.z + this.z;
    const xx = this.x * x2, xy = this.x * y2, xz = this.x * z2;
    const yy = this.y * y2, yz = this.y * z2, zz = this.z * z2;
    const wx = this.w * x2, wy = this.w * y2, wz = this.w * z2;
    m[0] = 1 - (yy + zz); m[4] = xy - wz; m[8] = xz + wy;
    m[1] = xy + wz; m[5] = 1 - (xx + zz); m[9] = yz - wx;
    m[2] = xz - wy; m[6] = yz + wx; m[10] = 1 - (xx + yy);
    m[3] = 0; m[7] = 0; m[11] = 0; m[12] = 0; m[13] = 0; m[14] = 0;
    m[15] = 1;
    return m;
  }
  toEuler() {
    const sqx = this.x * this.x, sqy = this.y * this.y, sqz = this.z * this.z;
    let x = Math.atan2(2 * this.x * this.w - 2 * this.y * this.z, 1 - 2 * sqx - 2 * sqy);
    let y;
    if (2 * this.x * this.z + 2 * this.y * this.w > 1 - sqx - sqy - sqz)
      y = Math.acos(2 * this.x * this.z + 2 * this.y * this.w);
    else if (2 * this.x * this.z + 2 * this.y * this.w < -1 + sqx + sqy + sqz)
      y = -Math.acos(2 * this.x * this.z + 2 * this.y * this.w);
    else
      y = Math.asin(2 * (this.x * this.z + this.y * this.w));
    const z = Math.atan2(2 * this.y * this.w - 2 * this.x * this.z, 1 - 2 * sqy - 2 * sqz);
    return { x, y, z };
  }
}

export class Mat4 {
  constructor() { this.m = new Float32Array(16); this.identity(); }
  identity() {
    this.m.fill(0);
    this.m[0] = this.m[5] = this.m[10] = this.m[15] = 1;
    return this;
  }
  clone() { const m = new Mat4(); m.m.set(this.m); return m; }
  copy(m) { this.m.set(m.m); return this; }
  static identity() { return new Mat4(); }
  translation(x, y, z) {
    this.identity();
    this.m[12] = x; this.m[13] = y; this.m[14] = z;
    return this;
  }
  scale(sx, sy, sz) {
    this.identity();
    this.m[0] = sx; this.m[5] = sy; this.m[10] = sz;
    return this;
  }
  multiply(b, out) {
    const o = (out || new Mat4()).m, a = this.m, bm = b.m;
    const r = new Float32Array(16);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++)
        r[j * 4 + i] = a[0 * 4 + i] * bm[j * 4 + 0] + a[1 * 4 + i] * bm[j * 4 + 1] +
                        a[2 * 4 + i] * bm[j * 4 + 2] + a[3 * 4 + i] * bm[j * 4 + 3];
    o.set(r);
    return this;
  }
  static multiply(a, b, out) {
    const o = (out || new Mat4()).m, am = a.m, bm = b.m;
    const r = new Float32Array(16);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++)
        r[j * 4 + i] = am[0 * 4 + i] * bm[j * 4 + 0] + am[1 * 4 + i] * bm[j * 4 + 1] +
                       am[2 * 4 + i] * bm[j * 4 + 2] + am[3 * 4 + i] * bm[j * 4 + 3];
    o.set(r);
    return out || new Mat4();
  }
  perspective(fov, aspect, near, far) {
    this.m.fill(0);
    const f = 1 / Math.tan(fov / 2);
    this.m[0] = f / aspect;
    this.m[5] = f;
    this.m[10] = (far + near) / (near - far);
    this.m[11] = -1;
    this.m[14] = (2 * far * near) / (near - far);
    return this;
  }
  lookAt(eye, target, up) {
    const z = new Vec3(eye.x - target.x, eye.y - target.y, eye.z - target.z).normalize();
    const x = Vec3.cross(up, z, new Vec3()).normalize();
    const y = Vec3.cross(z, x, new Vec3());
    this.m[0] = x.x; this.m[4] = x.y; this.m[8] = x.z; this.m[12] = -x.dot(eye);
    this.m[1] = y.x; this.m[5] = y.y; this.m[9] = y.z; this.m[13] = -y.dot(eye);
    this.m[2] = z.x; this.m[6] = z.y; this.m[10] = z.z; this.m[14] = -z.dot(eye);
    this.m[3] = 0; this.m[7] = 0; this.m[11] = 0; this.m[15] = 1;
    return this;
  }
  ortho(l, r, b, t, n, f) {
    this.m.fill(0);
    this.m[0] = 2 / (r - l);
    this.m[5] = 2 / (t - b);
    this.m[10] = -2 / (f - n);
    this.m[12] = -(r + l) / (r - l);
    this.m[13] = -(t + b) / (t - b);
    this.m[14] = -(f + n) / (f - n);
    this.m[15] = 1;
    return this;
  }
  transpose() {
    const m = this.m;
    [m[1], m[4]] = [m[4], m[1]];
    [m[2], m[8]] = [m[8], m[2]];
    [m[3], m[12]] = [m[12], m[3]];
    [m[6], m[9]] = [m[9], m[6]];
    [m[7], m[11]] = [m[11], m[7]];
    return this;
  }
  invert() {
    const m = this.m;
    const inv = new Float32Array(16);
    inv[0] = m[5] * m[10] * m[15] - m[5] * m[11] * m[14] - m[9] * m[10] * m[15] + m[9] * m[11] * m[14] + m[13] * m[10] * m[15] - m[13] * m[11] * m[14];
    inv[4] = -m[4] * m[10] * m[15] + m[4] * m[11] * m[14] + m[8] * m[10] * m[15] - m[8] * m[11] * m[14] - m[12] * m[10] * m[15] + m[12] * m[11] * m[14];
    inv[8] = m[4] * m[9] * m[15] - m[4] * m[11] * m[13] - m[8] * m[9] * m[15] + m[8] * m[11] * m[13] + m[12] * m[9] * m[15] - m[12] * m[11] * m[13];
    inv[12] = -m[4] * m[9] * m[14] + m[4] * m[10] * m[13] + m[8] * m[9] * m[14] - m[8] * m[10] * m[13] - m[12] * m[9] * m[14] + m[12] * m[10] * m[13];
    inv[1] = -m[1] * m[10] * m[15] + m[1] * m[11] * m[14] + m[9] * m[10] * m[15] - m[9] * m[11] * m[14] - m[13] * m[10] * m[15] + m[13] * m[11] * m[14];
    inv[5] = m[0] * m[10] * m[15] - m[0] * m[11] * m[14] - m[8] * m[10] * m[15] + m[8] * m[11] * m[14] + m[12] * m[10] * m[15] - m[12] * m[11] * m[14];
    inv[9] = -m[0] * m[9] * m[15] + m[0] * m[11] * m[13] + m[8] * m[9] * m[15] - m[8] * m[11] * m[13] - m[12] * m[9] * m[15] + m[12] * m[11] * m[13];
    inv[13] = m[0] * m[9] * m[14] - m[0] * m[10] * m[13] - m[8] * m[9] * m[14] + m[8] * m[10] * m[13] + m[12] * m[9] * m[14] - m[12] * m[10] * m[13];
    inv[2] = m[1] * m[10] * m[15] - m[1] * m[11] * m[14] - m[5] * m[10] * m[15] + m[5] * m[11] * m[14] + m[13] * m[10] * m[15] - m[13] * m[11] * m[14];
    inv[6] = -m[0] * m[10] * m[15] + m[0] * m[11] * m[14] + m[4] * m[10] * m[15] - m[4] * m[11] * m[14] - m[12] * m[10] * m[15] + m[12] * m[11] * m[14];
    inv[10] = m[0] * m[9] * m[15] - m[0] * m[11] * m[13] - m[4] * m[9] * m[15] + m[4] * m[11] * m[13] + m[12] * m[9] * m[15] - m[12] * m[11] * m[13];
    inv[14] = -m[0] * m[9] * m[14] + m[0] * m[10] * m[13] + m[4] * m[9] * m[14] - m[4] * m[10] * m[13] - m[12] * m[9] * m[14] + m[12] * m[10] * m[13];
    inv[3] = -m[1] * m[9] * m[15] + m[1] * m[11] * m[13] + m[5] * m[9] * m[15] - m[5] * m[11] * m[13] - m[13] * m[9] * m[15] + m[13] * m[11] * m[13];
    inv[7] = m[0] * m[9] * m[15] - m[0] * m[11] * m[13] - m[4] * m[9] * m[15] + m[4] * m[11] * m[13] + m[12] * m[9] * m[15] - m[12] * m[11] * m[13];
    inv[11] = -m[0] * m[9] * m[14] + m[0] * m[10] * m[13] + m[4] * m[9] * m[14] - m[4] * m[10] * m[13] - m[12] * m[9] * m[14] + m[12] * m[10] * m[13];
    inv[15] = m[0] * m[9] * m[14] - m[0] * m[10] * m[13] - m[4] * m[9] * m[14] + m[4] * m[10] * m[13] + m[12] * m[9] * m[14] - m[12] * m[10] * m[13];
    let det = m[0] * inv[0] + m[1] * inv[4] + m[2] * inv[8] + m[3] * inv[12];
    if (det === 0) return this;
    det = 1 / det;
    for (let i = 0; i < 16; i++) m[i] = inv[i] * det;
    return this;
  }
  transformPoint(v, out) {
    const m = this.m;
    const x = v.x, y = v.y, z = v.z;
    const w = m[3] * x + m[7] * y + m[11] * z + m[15] || 1;
    return (out || new Vec3()).set(
      (m[0] * x + m[4] * y + m[8] * z + m[12]) / w,
      (m[1] * x + m[5] * y + m[9] * z + m[13]) / w,
      (m[2] * x + m[6] * y + m[10] * z + m[14]) / w
    );
  }
  transformDirection(v, out) {
    const m = this.m;
    return (out || new Vec3()).set(
      m[0] * v.x + m[4] * v.y + m[8] * v.z,
      m[1] * v.x + m[5] * v.y + m[9] * v.z,
      m[2] * v.x + m[6] * v.y + m[10] * v.z
    );
  }
  static composition(position, rotation, scale) {
    const m = new Mat4();
    const q = rotation.clone().normalize();
    const rm = q.toMat4(m.m);
    rm[0] *= scale.x; rm[4] *= scale.y; rm[8] *= scale.z;
    rm[1] *= scale.x; rm[5] *= scale.y; rm[9] *= scale.z;
    rm[2] *= scale.x; rm[6] *= scale.y; rm[10] *= scale.z;
    m.m[12] = position.x; m.m[13] = position.y; m.m[14] = position.z;
    m.m[15] = 1;
    return m;
  }
  decompose(out) {
    const m = this.m;
    const sx = Math.sqrt(m[0] * m[0] + m[1] * m[1] + m[2] * m[2]);
    const sy = Math.sqrt(m[4] * m[4] + m[5] * m[5] + m[6] * m[6]);
    const sz = Math.sqrt(m[8] * m[8] + m[9] * m[9] + m[10] * m[10]);
    out.position = new Vec3(m[12], m[13], m[14]);
    out.scale = new Vec3(sx || 1, sy || 1, sz || 1);
    const invSx = 1 / (sx || 1), invSy = 1 / (sy || 1), invSz = 1 / (sz || 1);
    const q = new Quat();
    q.x = (m[2] * invSz - m[6] * invSy) * 0.5;
    q.y = (m[6] * invSx - m[10] * invSz) * 0.5;
    q.z = (m[10] * invSy - m[4] * invSz) * 0.5;
    q.w = Math.sqrt(Math.max(0, 1 - q.x * q.x - q.y * q.y - q.z * q.z));
    out.rotation = q;
    return out;
  }
}

export class AABB {
  constructor(center, halfExtents) { this.center = center.clone(); this.halfExtents = halfExtents.clone(); }
  static fromCorners(min, max) {
    const c = Vec3.lerp(min, max, 0.5);
    const h = Vec3.sub(max, min).scale(0.5);
    return new AABB(c, h);
  }
  intersect(aabb) {
    for (const axis of ['x', 'y', 'z'])
      if (Math.abs(this.center[axis] - aabb.center[axis]) > this.halfExtents[axis] + aabb.halfExtents[axis])
        return false;
    return true;
  }
  containsPoint(p) {
    for (const axis of ['x', 'y', 'z'])
      if (Math.abs(p[axis] - this.center[axis]) > this.halfExtents[axis]) return false;
    return true;
  }
}
