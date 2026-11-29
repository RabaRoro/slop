import { Mat4, Vec3, Quat } from '../engine/math.js';
import { Node, Camera } from '../engine/scene.js';
import { createBox, createGround, createCylinder } from '../engine/mesh.js';
import { Animation } from '../engine/animation.js';
import { Skeleton, Bone } from '../engine/skeleton.js';
import { loadGLTFFromFile } from '../engine/gltf.js';
import { compileNormalMatrix } from '../engine/renderer.js';
import { Input } from '../engine/input.js';

const LIGHT = {
  dir: [0.3, 1, 0.5],
  color: [1, 1, 0.95],
  ambient: [0.2, 0.2, 0.25],
  fogColor: [0.04, 0.04, 0.08],
  fogDensity: 0.005,
};

export class Editor {
  constructor(renderer, canvas, game) {
    this.renderer = renderer;
    this.canvas = canvas;
    this.game = game;
    this.gl = renderer.gl;
    this.models = [];
    this.selectedModel = null;
    this.currentAnim = null;
    this.playing = false;
    this.looping = true;
    this._time = 0;
    this._editorNode = null;
    this._editorSkeleton = null;
    this._editorCam = new Camera();
    this._camAngle = 0.8;
    this._camDist = 5;
    this._camHeight = 2;
    this._camTarget = Vec3.zero();
    this._fps = 0;
    this._drawTimeline = null;
    this._scrubbing = false;
    this._editorInput = null;
  }

  init() {
    this._editorInput = new Input(this.canvas);
    this._setupUI();
    this._setupTimeline();
    this._buildDefaultModel();
  }

  _setupUI() {
    const modelFile = document.getElementById('model-file');
    const animFile = document.getElementById('anim-file');
    const objSelect = document.getElementById('obj-select');
    const animSelect = document.getElementById('anim-select');

    document.getElementById('btn-import-model').addEventListener('click', () => modelFile.click());
    document.getElementById('btn-import-anim').addEventListener('click', () => animFile.click());

    modelFile.addEventListener('change', async e => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const result = await loadGLTFFromFile(this.gl, file);
        const model = {
          name: file.name.replace(/\.\w+$/, ''),
          meshes: result.meshes,
          skeleton: result.skeleton,
          animations: result.animations,
          nodes: result.nodes,
          isDefault: false,
        };
        this.models.push(model);
        this._selectModel(model);
        this._toast('Imported model: ' + model.name);
      } catch (err) {
        this._toast('Import failed: ' + err.message);
      }
    });

    animFile.addEventListener('change', async e => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        if (file.name.endsWith('.json')) {
          const text = await file.text();
          const anim = Animation.fromJSON(JSON.parse(text));
          this._addAnimation(anim, file.name);
        } else {
          const result = await loadGLTFFromFile(this.gl, file);
          for (const anim of result.animations) this._addAnimation(anim, file.name);
        }
      } catch (err) {
        this._toast('Import animation failed: ' + err.message);
      }
    });

    objSelect.addEventListener('change', () => {
      const i = parseInt(objSelect.value);
      if (!isNaN(i)) this._selectModel(this.models[i]);
    });

    animSelect.addEventListener('change', () => {
      const val = animSelect.value;
      if (!val || val === 'none') { this.currentAnim = null; this.playing = false; return; }
      const [mi, ai] = val.split(':');
      const model = this.models[parseInt(mi)];
      if (model && model.animations[parseInt(ai)]) this._playAnimation(model.animations[parseInt(ai)]);
    });

    document.getElementById('btn-play-anim').addEventListener('click', () => {
      if (this.currentAnim) { this.playing = true; this._time = 0; }
    });
    document.getElementById('btn-stop-anim').addEventListener('click', () => {
      this.playing = false; this._time = 0;
    });
    document.getElementById('btn-loop-anim').addEventListener('click', () => {
      this.looping = !this.looping;
      document.getElementById('btn-loop-anim').textContent = this.looping ? 'Loop' : 'No Loop';
    });
    document.getElementById('btn-add-kf').addEventListener('click', () => this._addKeyframe());
    document.getElementById('btn-snap-kf').addEventListener('click', () => this._toast('Snap: position cursor in 3D view'));

    document.getElementById('tl-play').addEventListener('click', () => {
      this.playing = true; this._time = 0;
    });
    document.getElementById('tl-stop').addEventListener('click', () => {
      this.playing = false; this._time = 0;
    });
    document.getElementById('tl-loop').addEventListener('click', () => {
      this.looping = !this.looping;
      document.getElementById('tl-loop').textContent = this.looping ? 'Loop' : 'No Loop';
    });
    document.getElementById('tl-add-kf').addEventListener('click', () => this._addKeyframe());
    document.getElementById('tl-scrub').addEventListener('click', () => {
      this._scrubbing = !this._scrubbing;
      document.getElementById('tl-scrub').textContent = this._scrubbing ? 'Scrub ON' : 'Scrub';
    });
  }

  _setupTimeline() {
    const tlCanvas = document.getElementById('timeline-canvas');
    const ctx = tlCanvas.getContext('2d');

    const resize = () => {
      const rect = tlCanvas.parentElement.getBoundingClientRect();
      tlCanvas.width = rect.width;
      tlCanvas.height = Math.max(60, rect.height - 50);
    };
    resize();
    window.addEventListener('resize', resize);

    this._drawTimeline = () => {
      ctx.clearRect(0, 0, tlCanvas.width, tlCanvas.height);
      const w = tlCanvas.width, h = tlCanvas.height;
      ctx.fillStyle = '#0e0e16';
      ctx.fillRect(0, 0, w, h);

      const totalDur = this.currentAnim ? this.currentAnim.duration : 2;
      const pxPerSec = w / Math.max(0.5, totalDur);

      // Ticks
      ctx.strokeStyle = '#1e1e2e';
      ctx.lineWidth = 1;
      ctx.font = '10px monospace';
      ctx.fillStyle = '#4a4a5e';
      const ticks = Math.min(20, Math.ceil(totalDur));
      for (let t = 0; t <= ticks; t++) {
        const x = (t / totalDur) * w;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
        ctx.fillText(t + 's', x + 2, 12);
      }

      // Playhead
      const phX = (this._time / Math.max(0.001, totalDur)) * w;
      ctx.strokeStyle = '#89b4fa';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(phX, 0); ctx.lineTo(phX, h); ctx.stroke();

      // Keyframe dots
      if (this.currentAnim) {
        let trackIdx = 0;
        for (const [boneName, track] of this.currentAnim.tracks) {
          const y = 25 + (trackIdx % 5) * 15;
          ctx.fillStyle = '#f9e2af';
          ctx.font = '9px monospace';
          ctx.fillText(boneName, 4, y + 3);
          for (const kf of track) {
            const kx = (kf.time / totalDur) * w;
            ctx.beginPath(); ctx.arc(kx + 40, y, 3, 0, Math.PI * 2); ctx.fill();
          }
          trackIdx++;
        }
      }

      document.getElementById('timeline-time').textContent =
        this._time.toFixed(2) + 's / ' + totalDur.toFixed(2) + 's';
    };

    const scrubTo = (clientX) => {
      const rect = tlCanvas.getBoundingClientRect();
      const totalDur = this.currentAnim ? this.currentAnim.duration : 2;
      this._time = Math.max(0, Math.min(totalDur, ((clientX - rect.left) / rect.width) * totalDur));
    };

    tlCanvas.addEventListener('mousedown', e => { this._scrubbing = true; scrubTo(e.clientX); });
    tlCanvas.addEventListener('mousemove', e => { if (this._scrubbing) scrubTo(e.clientX); });
    tlCanvas.addEventListener('mouseup', () => { this._scrubbing = false; });
  }

  _buildDefaultModel() {
    const gl = this.gl;
    const root = new Node('root');
    root.position.set(0, 0, 0);

    const torso = new Node('torso');
    torso.position.set(0, 0.5, 0);
    torso.scale.set(0.4, 0.6, 0.25);
    torso.mesh = createBox(gl, 1, 1, 1, [0.3, 0.5, 0.9]);
    root.addChild(torso);

    const head = new Node('head');
    head.position.set(0, 0.45, 0);
    head.scale.set(0.25, 0.25, 0.25);
    head.mesh = createBox(gl, 1, 1, 1, [0.9, 0.8, 0.7]);
    torso.addChild(head);

    const armL = new Node('armL');
    armL.position.set(-0.25, 0.1, 0);
    armL.scale.set(0.1, 0.45, 0.1);
    armL.mesh = createBox(gl, 1, 1, 1, [0.8, 0.7, 0.6]);
    torso.addChild(armL);

    const armR = new Node('armR');
    armR.position.set(0.25, 0.1, 0);
    armR.scale.set(0.1, 0.45, 0.1);
    armR.mesh = createBox(gl, 1, 1, 1, [0.8, 0.7, 0.6]);
    torso.addChild(armR);

    const legL = new Node('legL');
    legL.position.set(-0.15, -0.35, 0);
    legL.scale.set(0.12, 0.4, 0.12);
    legL.mesh = createBox(gl, 1, 1, 1, [0.2, 0.2, 0.3]);
    root.addChild(legL);

    const legR = new Node('legR');
    legR.position.set(0.15, -0.35, 0);
    legR.scale.set(0.12, 0.4, 0.12);
    legR.mesh = createBox(gl, 1, 1, 1, [0.2, 0.2, 0.3]);
    root.addChild(legR);

    root.updateWorld();
    this._editorNode = root;

    // Build skeleton from node tree
    const names = ['root', 'torso', 'head', 'armL', 'armR', 'legL', 'legR'];
    const parents = [-1, 0, 1, 1, 1, 0, 0];
    const bones = [];
    for (let i = 0; i < names.length; i++) {
      const b = new Bone(names[i], parents[i] >= 0 ? parents[i] : -1);
      bones.push(b);
    }
    this._editorSkeleton = new Skeleton(bones);

    // Walk animation
    const walkAnim = new Animation('Walk', 2, true);
    walkAnim.addEulerKeyframe('legL', 0, 0, 0, 0.4);
    walkAnim.addEulerKeyframe('legL', 1, 0, 0, -0.4);
    walkAnim.addEulerKeyframe('legL', 2, 0, 0, 0.4);
    walkAnim.addEulerKeyframe('legR', 0, 0, 0, -0.4);
    walkAnim.addEulerKeyframe('legR', 1, 0, 0, 0.4);
    walkAnim.addEulerKeyframe('legR', 2, 0, 0, -0.4);
    walkAnim.addEulerKeyframe('armL', 0, 0, 0, -0.3);
    walkAnim.addEulerKeyframe('armL', 1, 0, 0, 0.3);
    walkAnim.addEulerKeyframe('armL', 2, 0, 0, -0.3);
    walkAnim.addEulerKeyframe('armR', 0, 0, 0, 0.3);
    walkAnim.addEulerKeyframe('armR', 1, 0, 0, -0.3);
    walkAnim.addEulerKeyframe('armR', 2, 0, 0, 0.3);
    walkAnim.sortKeyframes();

    // Idle animation (subtle breathing)
    const idleAnim = new Animation('Idle', 3, true);
    idleAnim.addEulerKeyframe('torso', 0, 0, 0, 0);
    idleAnim.addEulerKeyframe('torso', 1.5, 0.05, 0, 0);
    idleAnim.addEulerKeyframe('torso', 3, 0, 0, 0);
    idleAnim.addEulerKeyframe('head', 0, 0, 0, 0);
    idleAnim.addEulerKeyframe('head', 1.5, -0.05, 0, 0);
    idleAnim.addEulerKeyframe('head', 3, 0, 0, 0);
    idleAnim.sortKeyframes();

    const model = {
      name: 'Default Figure',
      meshes: [],
      skeleton: this._editorSkeleton,
      animations: [walkAnim, idleAnim],
      nodes: [root],
      isDefault: true,
    };
    this.models.push(model);
    this._selectModel(model);
  }

  _selectModel(model) {
    this.selectedModel = model;
    this._updateObjSelect();
    this._updateAnimSelect(null);
    this._renderKeyframeList();
  }

  _addAnimation(anim, sourceName) {
    const model = this.selectedModel || this.models[0];
    if (!model) return;
    if (!model.animations) model.animations = [];
    model.animations.push(anim);
    this._updateAnimSelect(anim);
    this._playAnimation(anim);
    this._toast('Imported: ' + anim.name + ' from ' + sourceName);
  }

  _playAnimation(anim) {
    this.currentAnim = anim;
    this.playing = true;
    this._time = 0;
  }

  _updateObjSelect() {
    const sel = document.getElementById('obj-select');
    sel.innerHTML = '';
    this.models.forEach((m, i) => {
      const opt = document.createElement('option');
      opt.value = i;
      opt.textContent = m.name;
      sel.appendChild(opt);
    });
    if (this.selectedModel) sel.value = this.models.indexOf(this.selectedModel);
  }

  _updateAnimSelect(selectedAnim) {
    const sel = document.getElementById('anim-select');
    sel.innerHTML = '<option value="none">(none)</option>';
    if (this.selectedModel && this.selectedModel.animations) {
      this.selectedModel.animations.forEach((a, i) => {
        const opt = document.createElement('option');
        opt.value = this.models.indexOf(this.selectedModel) + ':' + i;
        opt.textContent = a.name || 'Anim ' + i;
        sel.appendChild(opt);
      });
    }
    if (selectedAnim) {
      const mi = this.selectedModel ? this.models.indexOf(this.selectedModel) : 0;
      const ai = this.selectedModel ? this.selectedModel.animations.indexOf(selectedAnim) : -1;
      if (ai >= 0) sel.value = mi + ':' + ai;
    }
  }

  _addKeyframe() {
    if (!this.currentAnim || !this._editorNode) return;
    const node = this._editorNode;
    const boneName = 'root';
    this.currentAnim.addKeyframe(
      boneName,
      this._time,
      node.position ? node.position.clone() : null,
      node.rotation ? node.rotation.clone() : null,
      null
    );
    this.currentAnim.sortKeyframes();
    this._renderKeyframeList();
    this._toast('Keyframe added at ' + this._time.toFixed(2) + 's');
  }

  _renderKeyframeList() {
    const list = document.getElementById('keyframe-list');
    list.innerHTML = '';
    if (!this.currentAnim) return;

    for (const [boneName, track] of this.currentAnim.tracks) {
      for (let i = 0; i < track.length; i++) {
        const kf = track[i];
        const row = document.createElement('div');
        row.className = 'kf-row';
        row.innerHTML = `
          <span class="time">${kf.time.toFixed(2)}s</span>
          <span class="prop">${boneName}</span>
          <span class="val">${kf.rotation ? 'r:' + kf.rotation.w.toFixed(2) : ''} ${kf.position ? 'p:(' + kf.position.x.toFixed(1) + ',' + kf.position.y.toFixed(1) + ',' + kf.position.z.toFixed(1) + ')' : ''}</span>
          <span class="del" title="Delete">×</span>
        `;
        row.querySelector('.del').onclick = () => {
          const t = this.currentAnim.tracks.get(boneName);
          if (t) t.splice(i, 1);
          this.currentAnim.keyframes = [...this.currentAnim.tracks.values()].flat();
          this._renderKeyframeList();
        };
        list.appendChild(row);
      }
    }
  }

  _toast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.style.display = 'block';
    setTimeout(() => { t.style.display = 'none'; }, 2500);
  }

  update(dt) {
    this._fps = Math.round(1 / Math.max(dt, 0.001));

    // Camera controls
    const input = this._editorInput;
    if (input) {
      this._camAngle += -input.getMouseDX() * 0.01;
      this._camHeight = Math.max(0.5, Math.min(10, this._camHeight - input.getMouseDY() * 0.05));
      const wheel = input.getWheelDelta();
      if (wheel !== 0) this._camDist = Math.max(1, Math.min(15, this._camDist + wheel * 0.02));
    }
    this._editorCam.orbitAround(this._camTarget, this._camAngle, this._camDist, this._camHeight);
    this._editorCam.aspect = this.canvas.clientWidth / this.canvas.clientHeight;
    this._editorCam.update();

    // Animation playback
    if (this.playing && this.currentAnim) {
      this._time += dt;
      if (this._time >= this.currentAnim.duration) {
        if (this.looping) this._time = 0;
        else { this._time = this.currentAnim.duration; this.playing = false; }
      }
    }

    // Apply animation to node tree
    if (this._editorNode && this.currentAnim) {
      this._applyAnimation(this.currentAnim, this._time, this._editorNode);
    }

    // Stats
    document.getElementById('stat-fps').textContent = this._fps;
    document.getElementById('stat-draws').textContent = this.renderer.drawCalls;
    document.getElementById('stat-tris').textContent = Math.round(this.renderer.triCount);
    document.getElementById('stat-bones').textContent = this._editorSkeleton ? this._editorSkeleton.bones.length : 0;

    if (this._drawTimeline) this._drawTimeline();
  }

  _applyAnimation(anim, time, root) {
    for (const [boneName, track] of anim.tracks) {
      const node = this._findNode(root, boneName);
      if (!node) continue;
      const outPos = Vec3.zero();
      const outRot = Quat.identity();
      anim.sample(boneName, time, outPos, outRot);
      if (outRot) node.rotation.copy(outRot);
      if (outPos && track[0] && track[0].position) node.position.copy(outPos);
    }
    root.updateWorld();
  }

  _findNode(root, name) {
    if (root.name === name) return root;
    for (const c of root.children) {
      const found = this._findNode(c, name);
      if (found) return found;
    }
    return null;
  }

  render() {
    const renderer = this.renderer;
    renderer.begin();
    const proj = this._editorCam.proj.m;
    const view = this._editorCam.view.m;

    // Ground
    {
      const ground = createGround(this.gl, 8);
      const m = Mat4.identity();
      renderer.setMainMatrices(proj, view, m, compileNormalMatrix(m), LIGHT);
      renderer.drawMesh(ground);
    }

    // Grid
    {
      const gv = [], gc = [];
      for (let i = -4; i <= 4; i++) {
        gv.push(i, 0.01, -4, i, 0.01, 4);
        gv.push(-4, 0.01, i, 4, 0.01, i);
        for (let j = 0; j < 2; j++) { gc.push(0.25, 0.25, 0.35); }
      }
      renderer.drawLines(gv, gc, gv.length / 3);
    }

    // Editor model
    if (this._editorNode) {
      this._renderNodeTree(this._editorNode, proj, view);
    }

    renderer.end();
  }

  _renderNodeTree(node, proj, view) {
    node.updateWorld();
    if (node.mesh) {
      const m = node.worldMatrix;
      this.renderer.setMainMatrices(proj, view, m, compileNormalMatrix(m), LIGHT);
      this.renderer.drawMesh(node.mesh);
    }
    for (const child of node.children) {
      this._renderNodeTree(child, proj, view);
    }
  }
}
