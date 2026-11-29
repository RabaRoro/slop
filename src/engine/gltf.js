import { Mat4, Vec3, Quat } from './math.js';
import { Skeleton, Bone } from './skeleton.js';
import { Animation } from './animation.js';

export function loadGLTFFromFile(gl, file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try { resolve(parseGLB(gl, reader.result)); }
      catch (e) { reject(e); }
    };
    reader.onerror = reject;
    reader.readAsArrayBuffer(file);
  });
}

function parseGLB(gl, buffer) {
  const view = new DataView(buffer);
  const magic = view.getUint32(0, true);
  if (magic !== 0x46546C67) throw new Error('Not a GLB file');
  const version = view.getUint32(4, true);
  if (version !== 2) throw new Error('GLB version ' + version + ' not supported');
  const jsonLen = view.getUint32(8, true);
  const jsonStr = new TextDecoder().decode(new Uint8Array(buffer, 12, jsonLen));
  const gltf = JSON.parse(jsonStr);

  let dataOffset = 12 + jsonLen;
  let binData = null;
  while (dataOffset < view.byteLength) {
    const chunkLen = view.getUint32(dataOffset, true);
    const chunkType = view.getUint32(dataOffset + 4, true);
    if (chunkType === 0x00474C42) {
      binData = buffer.slice(dataOffset + 8, dataOffset + 8 + chunkLen);
    }
    dataOffset += 8 + chunkLen;
  }

  function readAccessor(accIdx) {
    const acc = gltf.accessors[accIdx];
    const bv = gltf.bufferViews[acc.bufferView];
    const base = binData || new Uint8Array(buffer);
    const off = (bv.byteOffset || 0) + (acc.byteOffset || 0);
    const count = acc.count;
    const cc = acc.type === 'VEC3' ? 3 : acc.type === 'VEC4' ? 4 : acc.type === 'VEC2' ? 2 : 1;
    const total = count * cc;
    let compType = Float32Array;
    if (acc.componentType === 5123) compType = Uint32Array;
    else if (acc.componentType === 5121) compType = Uint16Array;
    else if (acc.componentType === 5125) compType = Uint8Array;
    return new compType(base.buffer, base.byteOffset + off, total);
  }

  // Build meshes
  const meshes = [];
  for (let mi = 0; mi < (gltf.meshes || []).length; mi++) {
    const meshDef = gltf.meshes[mi];
    const primitives = [];
    for (const prim of meshDef.primitives) {
      const pos = readAccessor(prim.attributes.POSITION);
      const norm = prim.attributes.NORMAL !== undefined ? readAccessor(prim.attributes.NORMAL) : null;
      const uv = prim.attributes.TEXCOORD_0 !== undefined ? readAccessor(prim.attributes.TEXCOORD_0) : null;
      const col = prim.attributes.COLOR_0 !== undefined ? readAccessor(prim.attributes.COLOR_0) : null;
      const idxData = prim.indices !== undefined ? readAccessor(prim.indices) : null;

      const vCount = pos.length / 3;
      const data = new Float32Array(vCount * 12);
      for (let v = 0; v < vCount; v++) {
        const off = v * 12;
        data[off]     = pos[v*3];     data[off+1] = pos[v*3+1];     data[off+2] = pos[v*3+2];
        data[off+3] = norm ? norm[v*3]   : 0;
        data[off+4] = norm ? norm[v*3+1] : 1;
        data[off+5] = norm ? norm[v*3+2] : 0;
        data[off+6] = uv ? uv[v*2] : 0;
        data[off+7] = uv ? uv[v*2+1] : 0;
        data[off+8] = col ? col[v*4] : 1;
        data[off+9] = col ? col[v*4+1] : 1;
        data[off+10]= col ? col[v*4+2] : 1;
        data[off+11]= 1;
      }

      let indexData;
      if (idxData) {
        indexData = idxData instanceof Uint32Array ? idxData : new Uint32Array(idxData);
      } else {
        indexData = new Uint32Array(vCount);
        for (let v = 0; v < vCount; v++) indexData[v] = v;
      }

      const vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      const ibo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indexData, gl.STATIC_DRAW);

      primitives.push({
        vbo, ibo,
        vertexCount: vCount,
        indexCount: indexData.length,
        stride: 12 * 4,
        offsets: { position: 0, normal: 3*4, uv: 6*4, color: 8*4 },
      });
    }
    meshes.push({ name: meshDef.name || 'mesh_' + mi, primitives });
  }

  // Parse skeleton
  let skeleton = null;
  if (gltf.skeleton && gltf.skeleton.length > 0) {
    const names = [], parents = [], lpos = [], lrot = [];
    for (let i = 0; i < gltf.skeleton.length; i++) {
      const nd = gltf.nodes[gltf.skeleton[i]];
      names.push(nd.name || 'bone_' + gltf.skeleton[i]);
      parents.push(nd.parent !== undefined ? gltf.skeleton.indexOf(nd.parent) : -1);
      lpos.push(nd.translation ? new Vec3(...nd.translation) : Vec3.zero());
      lrot.push(nd.rotation ? new Quat(...nd.rotation) : Quat.identity());
    }
    const bones = [];
    for (let i = 0; i < names.length; i++) {
      const b = new Bone(names[i], parents[i] >= 0 ? parents[i] : -1);
      b.localPosition.copy(lpos[i]);
      b.localRotation.copy(lrot[i]);
      bones.push(b);
    }
    skeleton = new Skeleton(bones);
  }

  // Parse animations
  const animations = [];
  for (let ai = 0; ai < (gltf.animations || []).length; ai++) {
    const animDef = gltf.animations[ai];
    const animName = animDef.name || 'anim_' + ai;
    const channels = animDef.channels || [];
    const samplers = animDef.samplers || [];
    let duration = 0;

    const anim = new Animation(animName, duration, true);

    for (const ch of channels) {
      const smp = samplers[ch.sampler];
      const timeData = readAccessor(smp.input);
      const valData = readAccessor(smp.output);
      const targetNode = gltf.nodes[ch.target.node];
      const boneName = targetNode?.name || 'node_' + ch.target.node;

      for (let t = 0; t < timeData.length; t++) {
        const time = timeData[t];
        duration = Math.max(duration, time);
        if (ch.path === 'translation') {
          anim.addKeyframe(boneName, time,
            new Vec3(valData[t*3], valData[t*3+1], valData[t*3+2]), null, null);
        } else if (ch.path === 'rotation') {
          anim.addKeyframe(boneName, time, null,
            new Quat(valData[t*4], valData[t*4+1], valData[t*4+2], valData[t*4+3]), null);
        } else if (ch.path === 'scale') {
          anim.addKeyframe(boneName, time, null, null,
            new Vec3(valData[t*3], valData[t*3+1], valData[t*3+2]));
        }
      }
    }
    anim.duration = duration;
    anim.sortKeyframes();
    animations.push(anim);
  }

  // Node hierarchy
  const nodes = [];
  for (let i = 0; i < (gltf.nodes || []).length; i++) {
    const nd = gltf.nodes[i];
    nodes.push({
      index: i,
      name: nd.name || 'node_' + i,
      parent: nd.parent !== undefined ? nd.parent : -1,
      mesh: nd.mesh !== undefined ? nd.mesh : -1,
      translation: nd.translation ? new Vec3(...nd.translation) : Vec3.zero(),
      rotation: nd.rotation ? new Quat(...nd.rotation) : Quat.identity(),
      scale: nd.scale ? new Vec3(...nd.scale) : new Vec3(1,1,1),
      children: [],
    });
    if (nodes[i].parent >= 0) nodes[nodes[i].parent]?.children.push(i);
  }
  const roots = nodes.filter(n => n.parent === -1);

  return { meshes, skeleton, animations, nodes, roots };
}
