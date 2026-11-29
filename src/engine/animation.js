import { Quat, Vec3 } from './math.js';

export class Animation {
  constructor(name, duration = 0, loops = true) {
    this.name = name;
    this.duration = duration;
    this.loops = loops;
    this.keyframes = [];
    this.tracks = new Map();
  }

  addKeyframe(boneName, time, position, rotation, scale) {
    const kf = {
      time,
      position: position ? position.clone() : null,
      rotation: rotation ? rotation.clone() : null,
      scale: scale ? scale.clone() : null,
    };
    this.keyframes.push(kf);
    if (!this.tracks.has(boneName)) this.tracks.set(boneName, []);
    this.tracks.get(boneName).push(kf);
    if (time > this.duration) this.duration = time;
    return kf;
  }

  addPositionKeyframe(boneName, time, x, y, z) {
    return this.addKeyframe(boneName, time, new Vec3(x, y, z), null, null);
  }

  addRotationKeyframe(boneName, time, x, y, z, w) {
    return this.addKeyframe(boneName, time, null, new Quat(x, y, z, w), null);
  }

  addEulerKeyframe(boneName, time, ex, ey, ez) {
    const q = Quat.fromEuler(ex, ey, ez);
    return this.addKeyframe(boneName, time, null, q, null);
  }

  sortKeyframes() {
    for (const [, track] of this.tracks) {
      track.sort((a, b) => a.time - b.time);
    }
  }

  sample(boneName, time, outPos, outRot) {
    const track = this.tracks.get(boneName);
    if (!track || track.length === 0) return null;

    // Find surrounding keyframes
    let i = 0;
    while (i < track.length - 1 && track[i + 1].time <= time) i++;

    const kfA = track[i];
    const kfB = track[i + 1] || track[i];
    const tA = kfA.time;
    const tB = kfB.time;
    const span = tB - tA;
    const t = span > 0 ? (time - tA) / span : 0;
    const tt = Math.min(1, Math.max(0, t));

    if (outPos) {
      if (kfA.position && kfB.position) {
        Vec3.lerp(kfA.position, kfB.position, tt, outPos);
      } else if (kfA.position) {
        outPos.copy(kfA.position);
      }
    }
    if (outRot) {
      if (kfA.rotation && kfB.rotation) {
        Quat.slerp(kfA.rotation, kfB.rotation, tt, outRot);
      } else if (kfA.rotation) {
        outRot.copy(kfA.rotation);
      }
    }
    return { position: outPos, rotation: outRot };
  }

  toJSON() {
    const tracks = {};
    for (const [name, track] of this.tracks) {
      tracks[name] = track.map(kf => ({
        time: kf.time,
        position: kf.position ? [kf.position.x, kf.position.y, kf.position.z] : null,
        rotation: kf.rotation ? [kf.rotation.x, kf.rotation.y, kf.rotation.z, kf.rotation.w] : null,
      }));
    }
    return { name, duration: this.duration, loops: this.loops, tracks };
  }

  static fromJSON(data) {
    const anim = new Animation(data.name, data.duration, data.loops !== false);
    for (const [boneName, track] of Object.entries(data.tracks)) {
      for (const kf of track) {
        const pos = kf.position ? new Vec3(kf.position[0], kf.position[1], kf.position[2]) : null;
        const rot = kf.rotation ? new Quat(kf.rotation[0], kf.rotation[1], kf.rotation[2], kf.rotation[3]) : null;
        anim.addKeyframe(boneName, kf.time, pos, rot, null);
      }
    }
    anim.sortKeyframes();
    return anim;
  }
}

export class AnimationPlayer {
  constructor(skeleton, root) {
    this.skeleton = skeleton;
    this.root = root;
    this.animations = new Map();
    this.current = null;
    this.time = 0;
    this.playing = false;
    this.looping = true;
    this.speed = 1;
    this._outPos = Vec3.zero();
    this._outRot = Quat.identity();
  }

  addAnimation(name, anim) {
    this.animations.set(name, anim);
  }

  play(name, loop = null) {
    const anim = this.animations.get(name);
    if (!anim) return;
    this.current = anim;
    this.time = 0;
    this.playing = true;
    this.looping = loop !== null ? loop : anim.loops;
  }

  stop() {
    this.playing = false;
    this.current = null;
    this.time = 0;
  }

  seek(time) {
    this.time = Math.max(0, Math.min(time, this.current ? this.current.duration : 0));
  }

  update(dt) {
    if (!this.playing || !this.current) return;
    this.time += dt * this.speed;
    if (this.time >= this.current.duration) {
      if (this.looping) {
        this.time = this.time % this.current.duration;
      } else {
        this.time = this.current.duration;
        this.playing = false;
      }
    }

    // Apply keyframe values to skeleton bones
    for (const [boneName, track] of this.current.tracks) {
      const bone = this.skeleton.bones.find(b => b.name === boneName);
      if (!bone) continue;

      const result = this.current.sample(boneName, this.time, this._outPos, this._outRot);
      if (result) {
        if (result.position) bone.localPosition.copy(result.position);
        if (result.rotation) bone.localRotation.copy(result.rotation);
      }
    }
  }
}

export class AnimationState {
  constructor() {
    this.states = new Map();
    this.current = null;
    this.prev = null;
    this.blend = 0;
    this.speed = 1;
  }

  setState(name, speed = 1) {
    this.prev = this.current;
    this.current = name;
    this.blend = 0;
    this.speed = speed;
  }

  update(dt) {
    if (this.prev) this.blend = Math.min(1, this.blend + dt * 4);
  }
}
