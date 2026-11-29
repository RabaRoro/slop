import { Mat4, Vec3, Quat } from './math.js';

export class Node {
  constructor(name = '') {
    this.name = name;
    this.children = [];
    this.parent = null;
    this.position = new Vec3();
    this.rotation = Quat.identity();
    this.scale = new Vec3(1, 1, 1);
    this.mesh = null;
    this.material = null;
    this.visible = true;
    this.boneIndex = -1;
    this.localMatrix = Mat4.identity();
    this.worldMatrix = Mat4.identity();
  }

  addChild(child) {
    child.parent = this;
    this.children.push(child);
    return child;
  }

  removeChild(child) {
    const i = this.children.indexOf(child);
    if (i >= 0) { this.children.splice(i, 1); child.parent = null; }
  }

  computeLocal() {
    this.localMatrix = Mat4.composition(this.position, this.rotation, this.scale);
  }

  updateWorld() {
    this.computeLocal();
    if (this.parent) {
      this.worldMatrix = Mat4.multiply(this.parent.worldMatrix, this.localMatrix, new Mat4());
    } else {
      this.worldMatrix.copy(this.localMatrix);
    }
    for (const c of this.children) c.updateWorld();
  }
}

export class Camera {
  constructor() {
    this.position = new Vec3(0, 1.5, 5);
    this.target = new Vec3(0, 1, 0);
    this.up = Vec3.unitY();
    this.fov = Math.PI / 4;
    this.near = 0.1;
    this.far = 200;
    this.aspect = 16 / 9;
    this.view = Mat4.identity();
    this.proj = Mat4.identity();
    this.localMatrix = Mat4.identity();
    this._angle = 0;
    this._dist = 5;
    this._height = 1.5;
  }

  orbitAround(target, angle, dist, height) {
    this._angle = angle;
    this._dist = dist;
    this._height = height;
    this.target.copy(target);
    const x = target.x + Math.sin(angle) * dist;
    const y = target.y + height;
    const z = target.z + Math.cos(angle) * dist;
    this.position.set(x, y, z);
  }

  update() {
    this.view.lookAt(this.position, this.target, this.up);
    this.proj.perspective(this.fov, this.aspect, this.near, this.far);
    this.localMatrix.lookAt(Vec3.zero(), this.position, this.up);
  }

  getForward() {
    const f = Vec3.sub(this.target, this.position).normalize();
    return f;
  }
}
