export class ParticleSystem {
  constructor() {
    this.max = 512;
    this.count = 0;
    // Interleaved: position(3f) + color(4f) + size(1f) = 8 floats = 32 bytes per particle
    this.interleaved = new Float32Array(this.max * 8);
    this.vel = new Float32Array(this.max * 3);
    this.life = new Float32Array(this.max);
    this.maxLife = new Float32Array(this.max);
  }

  emit(origin, count, config) {
    for (let i = 0; i < count && this.count < this.max; i++) {
      const idx = this.count++;
      const off = idx * 8;
      this.interleaved[off]     = origin.x + (Math.random() - 0.5) * (config.spread || 0.1);
      this.interleaved[off + 1] = origin.y + (Math.random() - 0.5) * (config.spread || 0.1);
      this.interleaved[off + 2] = origin.z + (Math.random() - 0.5) * (config.spread || 0.1);
      this.interleaved[off + 3] = config.color?.[0] ?? 1;
      this.interleaved[off + 4] = config.color?.[1] ?? 1;
      this.interleaved[off + 5] = config.color?.[2] ?? 0.5;
      this.interleaved[off + 6] = config.alpha ?? 1;
      this.interleaved[off + 7] = config.size || 4;

      this.vel[idx * 3]     = (Math.random() - 0.5) * (config.speed || 2);
      this.vel[idx * 3 + 1] = (config.upward || 0.5) + (Math.random() - 0.5) * (config.speed || 2);
      this.vel[idx * 3 + 2] = (Math.random() - 0.5) * (config.speed || 2);

      this.life[idx] = config.life || 1;
      this.maxLife[idx] = config.life || 1;
    }
  }

  update(dt) {
    let w = 0;
    for (let i = 0; i < this.count; i++) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) continue;

      const srcOff = i * 8;
      const dstOff = w * 8;

      // Update position
      this.interleaved[dstOff]     = this.interleaved[srcOff]     + this.vel[i*3] * dt;
      this.interleaved[dstOff + 1] = this.interleaved[srcOff + 1] + this.vel[i*3+1] * dt;
      this.interleaved[dstOff + 2] = this.interleaved[srcOff + 2] + this.vel[i*3+2] * dt;
      this.vel[i*3+1] -= 3 * dt;

      // Color fade
      const lifeRatio = this.life[i] / this.maxLife[i];
      this.interleaved[dstOff + 3] = this.interleaved[srcOff + 3];
      this.interleaved[dstOff + 4] = this.interleaved[srcOff + 4];
      this.interleaved[dstOff + 5] = this.interleaved[srcOff + 5];
      this.interleaved[dstOff + 6] = lifeRatio;
      this.interleaved[dstOff + 7] = this.interleaved[srcOff + 7];

      if (w !== i) {
        this.vel[w*3] = this.vel[i*3];
        this.vel[w*3+1] = this.vel[i*3+1];
        this.vel[w*3+2] = this.vel[i*3+2];
        this.life[w] = this.life[i];
        this.maxLife[w] = this.maxLife[i];
      }
      w++;
    }
    this.count = w;
  }
}
