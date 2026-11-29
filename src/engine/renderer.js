import { Mat4, Vec3, Quat } from './math.js';

const VS = `#version 300 es
precision highp float;
in vec3 a_pos;
in vec3 a_norm;
in vec2 a_uv;
in vec4 a_col;

uniform mat4 u_model;
uniform mat4 u_view;
uniform mat4 u_proj;
uniform mat3 u_normMat;

out vec3 v_normal;
out vec2 v_uv;
out vec4 v_color;
out vec3 v_worldPos;

void main() {
  vec4 wp = u_model * vec4(a_pos, 1.0);
  gl_Position = u_proj * u_view * wp;
  v_normal = u_normMat * a_norm;
  v_uv = a_uv;
  v_color = a_col;
  v_worldPos = wp.xyz;
}`;

const FS = `#version 300 es
precision highp float;
in vec3 v_normal;
in vec2 v_uv;
in vec4 v_color;
in vec3 v_worldPos;

uniform vec3 u_lightDir;
uniform vec3 u_lightColor;
uniform vec3 u_ambient;
uniform vec3 u_fogColor;
uniform float u_fogDensity;
uniform vec4 u_tint;

out vec4 fragColor;

void main() {
  vec3 n = normalize(v_normal);
  vec3 l = normalize(u_lightDir);
  float diff = max(dot(n, l), 0.0);
  vec3 c = (u_ambient + u_lightColor * diff * 0.8 + 0.2) * v_color.rgb;
  float dist = length(v_worldPos);
  float fog = 1.0 - exp(-u_fogDensity * dist * dist);
  c = mix(c, u_fogColor, clamp(fog, 0.0, 1.0));
  fragColor = vec4(c * u_tint.rgb, v_color.a * u_tint.a);
}`;

const PVS = `#version 300 es
precision highp float;
in vec3 a_pos;
in vec4 a_col;
in float a_size;
uniform mat4 u_view;
uniform mat4 u_proj;
out vec4 v_col;
void main() {
  gl_Position = u_proj * u_view * vec4(a_pos, 1.0);
  v_col = a_col;
  gl_PointSize = a_size;
}`;

const PFS = `#version 300 es
precision highp float;
in vec4 v_col;
out vec4 fragColor;
void main() {
  float d = length(gl_PointCoord - vec2(0.5));
  if (d > 0.5) discard;
  fragColor = vec4(v_col.rgb, v_col.a * smoothstep(0.5, 0.2, d));
}`;

const LVS = `#version 300 es
precision highp float;
in vec3 a_pos;
in vec3 a_col;
uniform mat4 u_view;
uniform mat4 u_proj;
out vec3 v_col;
void main() {
  gl_Position = u_proj * u_view * vec4(a_pos, 1.0);
  v_col = a_col;
  gl_PointSize = 3.0;
}`;

const LFS = `#version 300 es
precision highp float;
in vec3 v_col;
out vec4 fragColor;
void main() {
  fragColor = vec4(v_col, 1.0);
}`;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
    if (!this.gl) throw new Error('WebGL2 not supported');
    const gl = this.gl;
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.clearColor(0.04, 0.04, 0.08, 1.0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    this.shaders = {};
    this.drawCalls = 0;
    this.triCount = 0;
    this.resize();
  }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    const w = this.canvas.clientWidth || 800;
    const h = this.canvas.clientHeight || 600;
    this.canvas.width = w * dpr;
    this.canvas.height = h * dpr;
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  init() {
    this.shaders.main = this._makeProgram(VS, FS, ['a_pos', 'a_norm', 'a_uv', 'a_col']);
    this.shaders.particle = this._makeProgram(PVS, PFS, ['a_pos', 'a_col', 'a_size']);
    this.shaders.line = this._makeProgram(LVS, LFS, ['a_pos', 'a_col']);
  }

  _makeProgram(vs, fs, attribs) {
    const gl = this.gl;
    const prog = gl.createProgram();
    const vsSh = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(vsSh, vs);
    gl.compileShader(vsSh);
    if (!gl.getShaderParameter(vsSh, gl.COMPILE_STATUS)) {
      throw new Error('VS: ' + gl.getShaderInfoLog(vsSh));
    }
    const fsSh = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fsSh, fs);
    gl.compileShader(fsSh);
    if (!gl.getShaderParameter(fsSh, gl.COMPILE_STATUS)) {
      throw new Error('FS: ' + gl.getShaderInfoLog(fsSh));
    }
    gl.attachShader(prog, vsSh);
    gl.attachShader(prog, fsSh);
    attribs.forEach((a, i) => gl.bindAttribLocation(prog, i, a));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error('Link: ' + gl.getProgramInfoLog(prog));
    }
    const u = {};
    for (let i = 0, n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS); i < n; i++) {
      const name = gl.getActiveUniform(prog, i).name;
      u[name] = gl.getUniformLocation(prog, name);
    }
    return { program: prog, u };
  }

  begin() {
    this.gl.clear(this.gl.COLOR_BUFFER_BIT | this.gl.DEPTH_BUFFER_BIT);
    this.drawCalls = 0;
    this.triCount = 0;
  }

  setMainMatrices(proj, view, model, normalMat, light) {
    const gl = this.gl;
    const s = this.shaders.main;
    gl.useProgram(s.program);
    const m4 = (m) => m.m || m;
    gl.uniformMatrix4fv(s.u.u_proj, false, m4(proj));
    gl.uniformMatrix4fv(s.u.u_view, false, m4(view));
    gl.uniformMatrix4fv(s.u.u_model, false, m4(model));
    gl.uniformMatrix3fv(s.u.u_normMat, false, normalMat);
    gl.uniform3fv(s.u.u_lightDir, light.dir || [0.3, 1, 0.5]);
    gl.uniform3fv(s.u.u_lightColor, light.color || [1, 1, 0.95]);
    gl.uniform3fv(s.u.u_ambient, light.ambient || [0.15, 0.15, 0.2]);
    gl.uniform3fv(s.u.u_fogColor, light.fogColor || [0.04, 0.04, 0.08]);
    gl.uniform1f(s.u.u_fogDensity, light.fogDensity || 0.015);
    gl.uniform4f(s.u.u_tint, light.tintR ?? 1, light.tintG ?? 1, light.tintB ?? 1, light.tintA ?? 1);
  }

  drawMesh(mesh, indexCount) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vbo);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.ibo);

    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, mesh.stride, mesh.offsets.position);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, mesh.stride, mesh.offsets.normal);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, mesh.stride, mesh.offsets.uv);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, mesh.stride, mesh.offsets.color);

    gl.drawElements(gl.TRIANGLES, indexCount || mesh.indexCount, gl.UNSIGNED_INT, 0);

    gl.disableVertexAttribArray(0);
    gl.disableVertexAttribArray(1);
    gl.disableVertexAttribArray(2);
    gl.disableVertexAttribArray(3);

    this.drawCalls++;
    this.triCount += (indexCount || mesh.indexCount) / 3;
  }

  drawParticles(interleavedData, count) {
    if (count <= 0) return;
    const gl = this.gl;
    const s = this.shaders.particle;
    gl.useProgram(s.program);

    const vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, interleavedData, gl.DYNAMIC_DRAW);

    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 32, 28);

    gl.drawArrays(gl.POINTS, 0, count);
    gl.disableVertexAttribArray(0);
    gl.disableVertexAttribArray(1);
    gl.disableVertexAttribArray(2);
    gl.deleteBuffer(vb);
    this.drawCalls++;
  }

  drawLines(verts, cols, count) {
    if (count <= 0) return;
    const gl = this.gl;
    const s = this.shaders.line;
    gl.useProgram(s.program);

    const vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    const data = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      data[i * 6] = verts[i * 3];
      data[i * 6 + 1] = verts[i * 3 + 1];
      data[i * 6 + 2] = verts[i * 3 + 2];
      data[i * 6 + 3] = cols[i * 3];
      data[i * 6 + 4] = cols[i * 3 + 1];
      data[i * 6 + 5] = cols[i * 3 + 2];
    }
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);

    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);

    gl.drawArrays(gl.POINTS, 0, count);
    gl.disableVertexAttribArray(0);
    gl.disableVertexAttribArray(1);
    gl.deleteBuffer(vb);
    this.drawCalls++;
  }

  end() {
    this.gl.useProgram(null);
  }
}

export function compileNormalMatrix(model) {
  const m = model.m;
  const a00 = m[0], a01 = m[1], a02 = m[2];
  const a10 = m[4], a11 = m[5], a12 = m[6];
  const a20 = m[8], a21 = m[9], a22 = m[10];
  const det = a00 * (a11 * a22 - a12 * a21) - a01 * (a10 * a22 - a12 * a20) + a02 * (a10 * a21 - a11 * a20);
  const inv = det !== 0 ? 1 / det : 1;
  const out = new Float32Array(9);
  out[0] = (a11 * a22 - a12 * a21) * inv;
  out[1] = (a02 * a21 - a01 * a22) * inv;
  out[2] = (a01 * a12 - a02 * a11) * inv;
  out[3] = (a12 * a20 - a10 * a22) * inv;
  out[4] = (a00 * a22 - a02 * a20) * inv;
  out[5] = (a02 * a10 - a00 * a12) * inv;
  out[6] = (a10 * a21 - a11 * a20) * inv;
  out[7] = (a01 * a20 - a00 * a21) * inv;
  out[8] = (a00 * a11 - a01 * a10) * inv;
  return out;
}
