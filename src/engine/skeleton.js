import { Mat4, Vec3, Quat } from './math.js';

export class Bone {
  constructor(name, parentIndex = -1) {
    this.name = name;
    this.parentIndex = parentIndex;
    this.localPosition = Vec3.zero();
    this.localRotation = Quat.identity();
    this.localScale = new Vec3(1, 1, 1);
    this.worldPosition = Vec3.zero();
    this.worldRotation = Quat.identity();
    this.worldScale = new Vec3(1, 1, 1);
    this.localMatrix = Mat4.identity();
    this.worldMatrix = Mat4.identity();
    this.restWorldMatrix = Mat4.identity();
    this.index = -1;
  }

  setLocal(pos, rot, scl) {
    this.localPosition.copy(pos);
    this.localRotation.copy(rot);
    if (scl) this.localScale.copy(scl);
  }

  computeLocal() {
    this.localMatrix = Mat4.composition(this.localPosition, this.localRotation, this.localScale);
  }

  computeWorld() {
    if (this.parentIndex >= 0 && this._parentWorld) {
      this.worldMatrix = Mat4.multiply(this._parentWorld, this.localMatrix, new Mat4());
    } else {
      this.worldMatrix.copy(this.localMatrix);
    }
  }
}

export class Skeleton {
  constructor(bones = []) {
    this.bones = bones || [];
    this.boneMatrices = new Float32Array(64 * 16);
    this.inverseRestMatrices = new Float32Array(64 * 16);
    this._setupInverseRest();
  }

  _setupInverseRest() {
    this.updateWorldMatrices();
    for (let i = 0; i < this.bones.length && i < 64; i++) {
      const bone = this.bones[i];
      bone.restWorldMatrix.copy(bone.worldMatrix);
      if (bone.restWorldMatrix.m) {
        bone.restWorldMatrix.invert();
        this.inverseRestMatrices.set(
          bone.restWorldMatrix.m,
          i * 16
        );
      }
    }
  }

  updateWorldMatrices() {
    // Simple top-down: bones with parentIndex -1 go first
    const n = this.bones.length;
    for (let i = 0; i < n; i++) {
      const bone = this.bones[i];
      if (bone.parentIndex >= 0 && bone.parentIndex < n) {
        // Try to find parent before us; if parent hasn't been computed, use identity
        const parent = this.bones[bone.parentIndex];
        if (parent.worldMatrix.m) {
          bone._parentWorld = parent.worldMatrix;
        } else {
          bone._parentWorld = Mat4.identity();
        }
      } else {
        bone._parentWorld = Mat4.identity();
      }
      bone.computeWorld();
    }
  }
}