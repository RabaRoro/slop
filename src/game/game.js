import { Mat4, Vec3, Quat } from '../engine/math.js';
import { Node, Camera } from '../engine/scene.js';
import { createBox, createCylinder, createGround, createSword, createWall } from '../engine/mesh.js';
import { Input } from '../engine/input.js';
import { ParticleSystem } from '../engine/particles.js';
import { compileNormalMatrix } from '../engine/renderer.js';

const S = {
  IDLE: 'idle', WALK: 'walk', ATTACK: 'attack', COMBO: 'combo',
  GUARD: 'guard', STAGGER: 'stagger', DODGE: 'dodge', KEN: 'ken', DEAD: 'dead',
};

export class Combatant {
  constructor(name, color, hp, postureMax) {
    this.name = name;
    this.color = color;
    this.hp = hp;
    this.maxHp = hp;
    this.posture = 0;
    this.maxPosture = postureMax;
    this.position = Vec3.zero();
    this.velocity = Vec3.zero();
    this.facing = 0;
    this.state = S.IDLE;
    this.stateTime = 0;
    this.iFrame = 0;
    this.hitFlash = 0;
    this.attackActive = false;
  }
  get isDead() { return this.state === S.DEAD; }
  get isStaggered() { return this.state === S.STAGGER; }
  get isAttacking() { return this.state === S.ATTACK || this.state === S.COMBO || this.state === S.KEN; }
  get isGuarding() { return this.state === S.GUARD; }

  takeHit(dmg, postureDmg) {
    if (this.iFrame > 0) return;
    if (this.isGuarding) {
      this.posture += postureDmg * 0.4;
      this.hp -= dmg * 0.1;
    } else {
      this.hp -= dmg;
      this.posture += postureDmg;
      this.hitFlash = 0.25;
    }
    if (this.posture >= this.maxPosture && !this.isDead) this.enterState(S.STAGGER, 1.5);
    if (this.hp <= 0) { this.hp = 0; this.enterState(S.DEAD, 999); }
  }

  enterState(state, duration) {
    this.state = state;
    this.stateTime = duration;
    this.attackActive = false;
  }

  update(dt) {
    this.stateTime = Math.max(0, this.stateTime - dt);
    this.hitFlash = Math.max(0, this.hitFlash - dt * 4);
    this.iFrame = Math.max(0, this.iFrame - dt);
    if (this.stateTime === 0 && this.state !== S.DEAD && this.state !== S.STAGGER) {
      this.state = S.IDLE;
    }
    if (this.state === S.STAGGER && this.stateTime === 0) this.state = S.IDLE;
    this.position.add(Vec3.add(Vec3.zero(), this.velocity, new Vec3()).scale(dt));
    this.velocity.scale(Math.max(0, 1 - 6 * dt));
    this.position.y = 0;
  }
}

export class Boss extends Combatant {
  constructor(name, difficulty) {
    super(name, [0.8, 0.2, 0.2], 200 * difficulty, 150 * difficulty);
    this.difficulty = difficulty;
    this.currentSkill = null;
    this.skillTimer = 0;
    this.aoeWarning = null;
    this.enraged = false;
    this.speed = 3;
    this.decideTimer = 0;
  }

  chooseSkill(playerPos, playerState) {
    this.decideTimer -= 0.1;
    if (this.decideTimer <= 0) {
      this.decideTimer = 0.8 + Math.random() * 0.6;

      if (this.hp < this.maxHp * 0.3 && !this.enraged) {
        this.enraged = true;
        this.speed *= 1.3;
        this.currentSkill = 'enrage';
        this.skillTimer = 1.5;
        this.aoeWarning = { pos: this.position.clone(), radius: 3, timer: 1.2 };
        this.enterState(S.ATTACK, 0);
        return;
      }

      const dist = Vec3.dist(this.position, playerPos);
      const r = Math.random();
      if (dist > 5) {
        this.currentSkill = r < 0.5 ? 'teleport' : 'charge';
      } else if (dist > 2.5) {
        this.currentSkill = r < 0.4 ? 'slash1' : r < 0.7 ? 'spin' : 'charge';
      } else {
        this.currentSkill = r < 0.3 ? 'slash1' : r < 0.6 ? 'slash2' : 'aoe';
      }
      this.enterState(S.ATTACK, 0);
      this.skillTimer = 0.8 + Math.random() * 0.4;
    }
  }

  executeSkill(dt, player) {
    if (!this.currentSkill) return;
    this.skillTimer -= dt;
    const d = this.difficulty;

    switch (this.currentSkill) {
      case 'slash1':
        if (this.skillTimer < 0.5 && this.skillTimer > 0.2) {
          this.attackActive = true;
          if (Vec3.dist(this.position, player.position) < 2.5) {
            const angle = Math.atan2(player.position.x - this.position.x, player.position.z - this.position.z);
            const diff = Math.abs(((angle - this.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
            if (diff < 1.0) player.takeHit(20 * d, 35 * d);
          }
        } else this.attackActive = false;
        break;

      case 'slash2':
        if (this.skillTimer < 0.6 && this.skillTimer > 0.4) {
          this.attackActive = true;
          if (Vec3.dist(this.position, player.position) < 2.5) player.takeHit(20 * d, 30 * d);
        } else if (this.skillTimer < 0.3 && this.skillTimer > 0.1) {
          this.attackActive = true;
          if (Vec3.dist(this.position, player.position) < 2.5) player.takeHit(30 * d, 50 * d);
        } else this.attackActive = false;
        break;

      case 'spin':
        this.facing += dt * 10;
        if (this.skillTimer < 0.4 && this.skillTimer > 0.1) {
          this.attackActive = true;
          if (Vec3.dist(this.position, player.position) < 2.2) player.takeHit(15 * d, 35 * d);
        } else this.attackActive = false;
        break;

      case 'teleport':
        if (this.skillTimer > 0.6) {
          this.aoeWarning = { pos: this.position.clone(), radius: 1.5, timer: 0.5 };
        } else if (this.skillTimer > 0.3) {
          const tx = player.position.x + (Math.random() - 0.5) * 6;
          const tz = player.position.z + (Math.random() - 0.5) * 6;
          this.position.x += (tx - this.position.x) * dt * 8;
          this.position.z += (tz - this.position.z) * dt * 8;
        }
        this.aoeWarning = null;
        break;

      case 'charge':
        if (this.skillTimer > 0.5) {
          this.facing = Math.atan2(player.position.x - this.position.x, player.position.z - this.position.z);
        } else {
          this.velocity.set(Math.sin(this.facing) * 8 * d, 0, Math.cos(this.facing) * 8 * d);
          if (Vec3.dist(this.position, player.position) < 1.5) {
            player.takeHit(30 * d, 40 * d);
            this.velocity.scale(0.2);
          }
        }
        break;

      case 'aoe':
        this.aoeWarning = this.aoeWarning || { pos: this.position.clone(), radius: 2.5, timer: 1.0 };
        this.aoeWarning.timer -= dt;
        if (this.aoeWarning.timer <= 0) {
          if (Vec3.dist(this.position, player.position) < 3.0) player.takeHit(35 * d, 25 * d);
          this.aoeWarning = null;
        }
        break;

      case 'enrage':
        if (this.aoeWarning) {
          this.aoeWarning.timer -= dt;
          if (this.aoeWarning.timer <= 0) {
            if (Vec3.dist(this.position, player.position) < this.aoeWarning.radius + 0.5)
              player.takeHit(40 * d, 30 * d);
            this.aoeWarning = null;
          }
        }
        break;
    }

    if (this.skillTimer <= 0) {
      this.currentSkill = null;
      this.attackActive = false;
      this.aoeWarning = null;
      this.enterState(S.IDLE, 0);
    }
  }
}

export class Player extends Combatant {
  constructor() {
    super('You', [0.3, 0.5, 0.9], 100, 100);
    this.moveSpeed = 4;
    this.attackDamage = 15;
    this.attackPosture = 20;
    this.comboDamage = [12, 12, 25];
    this.comboPosture = [15, 15, 40];
    this.dodgeSpeed = 12;
    this.dodgeTime = 0.35;
    this.dodgeIframe = 0.25;
    this.kenGauge = 100;
    this.kenMaxGauge = 100;
    this.kenDamage = 50;
    this.kenPosture = 60;
    this.kenCooldown = 0;
    this._attackStep = 0;
  }

  handleInput(input, dt) {
    if (this.isDead) return;
    this.kenCooldown = Math.max(0, this.kenCooldown - dt);

    let mx = 0, mz = 0;
    if (input.isDown('KeyW')) mz -= 1;
    if (input.isDown('KeyS')) mz += 1;
    if (input.isDown('KeyA')) mx -= 1;
    if (input.isDown('KeyD')) mx += 1;

    const ml = Math.sqrt(mx * mx + mz * mz);
    if (ml > 0 && !this.isAttacking && !this.isStaggered) {
      this.velocity.x = (mx / ml) * this.moveSpeed;
      this.velocity.z = (mz / ml) * this.moveSpeed;
      this.facing = Math.atan2(mx / ml, mz / ml);
      if (this.state === S.IDLE) this.enterState(S.WALK, 0.1);
    }

    if (input.justPressed('ShiftLeft') && !this.isAttacking && !this.isStaggered) {
      this.enterState(S.DODGE, this.dodgeTime);
      this.iFrame = this.dodgeIframe;
      if (ml > 0) {
        this.velocity.x = (mx / ml) * this.dodgeSpeed;
        this.velocity.z = (mz / ml) * this.dodgeSpeed;
      } else {
        this.velocity.x = Math.sin(this.facing) * this.dodgeSpeed;
        this.velocity.z = Math.cos(this.facing) * this.dodgeSpeed;
      }
    }

    if (input.justPressed('KeyJ') && !this.isAttacking && !this.isStaggered) {
      this.enterState(S.ATTACK, 0.4);
      this._attackStep = 0;
    }
    if (input.justPressed('KeyK') && !this.isAttacking && !this.isStaggered) {
      this.enterState(S.COMBO, 0.6);
      this._attackStep = 0;
    }
    if (input.isDown('KeyL') && !this.isAttacking && !this.isStaggered) {
      this.enterState(S.GUARD, 0.1);
    } else if (this.isGuarding) {
      this.state = S.IDLE;
    }
    if (input.justPressed('KeyU') && this.kenGauge >= this.kenMaxGauge && this.kenCooldown <= 0 && !this.isAttacking) {
      this.enterState(S.KEN, 1.0);
      this.kenGauge = 0;
      this.kenCooldown = 3;
      this.velocity.x = Math.sin(this.facing) * 5;
      this.velocity.z = Math.cos(this.facing) * 5;
    }
  }

  canHitBoss() {
    if (this.state === S.ATTACK) return this.stateTime < 0.25 && this.stateTime > 0.05;
    if (this.state === S.COMBO) return this.stateTime < 0.45 && this.stateTime > 0.15;
    if (this.state === S.KEN) return this.stateTime < 0.8 && this.stateTime > 0.2;
    return false;
  }

  getHitDamage() {
    if (this.state === S.ATTACK) return this.attackDamage;
    if (this.state === S.COMBO) return this.comboDamage[Math.min(this._attackStep, 2)];
    if (this.state === S.KEN) return this.kenDamage;
    return 0;
  }

  getHitPosture() {
    if (this.state === S.ATTACK) return this.attackPosture;
    if (this.state === S.COMBO) return this.comboPosture[Math.min(this._attackStep, 2)];
    if (this.state === S.KEN) return this.kenPosture;
    return 0;
  }

  update(dt, input) {
    super.update(dt);
    this.handleInput(input, dt);
    if (this.state === S.COMBO && this.stateTime < 0.45) {
      this._attackStep = Math.min(2, Math.floor((0.6 - this.stateTime) / 0.2));
    }
    if (this.kenGauge < this.kenMaxGauge && this.state === S.IDLE) {
      this.kenGauge = Math.min(this.kenMaxGauge, this.kenGauge + dt * 10);
    }
  }
}

export class Game {
  constructor(renderer, input, canvas) {
    this.renderer = renderer;
    this.input = input;
    this.canvas = canvas;
    this.player = new Player();
    this.boss = null;
    this.floor = 1;
    this.totalKills = 0;
    this.gameTime = 0;
    this.gameState = 'playing';
    this.floorClearTimer = 0;
    this.particles = new ParticleSystem();
    this.camera = new Camera();
    this.cameraAngle = 0;
    this.cameraDist = 8;
    this.cameraHeight = 4;

    const gl = renderer.gl;
    this.meshes = {
      ground: createGround(gl, 20),
      box: createBox(gl, 1, 1, 1),
      sword: createSword(gl),
      wall: createWall(gl, 20, 1),
      pillar: createCylinder(gl, 0.3, 3, 12, [0.4, 0.4, 0.5]),
    };

    this._buildArena();
    this._spawnBoss();
  }

  _buildArena() {
    this.arenaNodes = [];
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const p = new Node('pillar' + i);
      p.position.set(Math.cos(angle) * 8, 1.5, Math.sin(angle) * 8);
      p.mesh = this.meshes.pillar;
      this.arenaNodes.push(p);
      p.updateWorld();
    }
    for (let i = 0; i < 4; i++) {
      const w = new Node('wall' + i);
      const pos = [[0, 0.5, -10], [0, 0.5, 10], [-10, 0.5, 0], [10, 0.5, 0]];
      const rot = Quat.fromEuler(0, 0, 0);
      w.position.set(...pos[i]);
      if (i >= 2) { w.scale.set(1, 1, 20); }
      w.rotation = Quat.fromAxisAngle(new Vec3(0, 1, 0), [0, 0, Math.PI / 2, -Math.PI / 2][i]);
      w.mesh = this.meshes.wall;
      this.arenaNodes.push(w);
      w.updateWorld();
    }
  }

  _spawnBoss() {
    const difficulty = 1 + this.floor * 0.3;
    const names = ['Oni', 'Dragon', 'Golem', 'Shadow', 'Flame', 'Storm'];
    const name = names[(this.floor - 1) % names.length];
    this.boss = new Boss(name + ' — Floor ' + this.floor, difficulty);
    this.boss.position.set(0, 0, -4);
    this.boss.facing = 0;

    this.player.position.set(0, 0, 3);
    this.player.hp = this.player.maxHp;
    this.player.posture = 0;
    this.player.enterState(S.IDLE, 0);
    this.player.kenGauge = this.player.kenMaxGauge;

    this.gameState = 'playing';
    this.floorClearTimer = 0;
  }

  update(dt) {
    if (this.gameState !== 'playing') {
      this.floorClearTimer -= dt;
      if (this.floorClearTimer <= 0) this._advanceFloor();
      return;
    }

    this.gameTime += dt;

    const wheel = this.input.getWheelDelta();
    if (wheel !== 0) this.cameraDist = Math.max(3, Math.min(20, this.cameraDist + wheel * 0.01));
    if (this.input.isMouseButtonDown(2)) {
      this.cameraAngle += -this.input.getMouseDX() * 0.005;
      this.cameraHeight = Math.max(1, Math.min(15, this.cameraHeight - this.input.getMouseDY() * 0.05));
    }

    const camTarget = Vec3.lerp(this.player.position, this.boss.position, 0.5);
    this.camera.orbitAround(camTarget, this.cameraAngle, this.cameraDist, this.cameraHeight);
    this.camera.aspect = this.canvas.clientWidth / this.canvas.clientHeight;
    this.camera.update();

    this.player.update(dt, this.input);
    this.boss.update(dt);

    if (!this.boss.isDead && !this.boss.isStaggered) {
      this.boss.chooseSkill(this.player.position, this.player.state);
      this.boss.executeSkill(dt, this.player);
    }

    if (this.player.canHitBoss()) {
      const dist = Vec3.dist(this.player.position, this.boss.position);
      const angle = Math.atan2(
        this.boss.position.x - this.player.position.x,
        this.boss.position.z - this.player.position.z
      );
      const facingDiff = Math.abs(((angle - this.player.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (dist < 2.5 && facingDiff < 1.2) {
        this.boss.takeHit(this.player.getHitDamage(), this.player.getHitPosture());
        this._spawnHit(this.boss.position, this.player.state === S.KEN);
      }
    }

    if (this.boss.attackActive) {
      // handled in executeSkill already
    }

    this.particles.update(dt);

    if (this.boss.isDead) {
      this.gameState = 'floorClear';
      this.floorClearTimer = 3;
      this.totalKills++;
    }
    if (this.player.isDead) {
      this.gameState = 'playerDead';
      this.floorClearTimer = 3;
    }
  }

  _advanceFloor() {
    if (this.gameState === 'playerDead') {
      this.player.hp = this.player.maxHp;
      this.player.posture = 0;
      this.player.enterState(S.IDLE, 0);
    } else {
      this.floor++;
    }
    this._spawnBoss();
  }

  _spawnHit(pos, isKen) {
    this.particles.emit(pos, isKen ? 40 : 15, {
      spread: isKen ? 0.5 : 0.2,
      speed: isKen ? 5 : 3,
      color: isKen ? [1, 0.5, 0.1] : [1, 0.3, 0.3],
      size: isKen ? 8 : 4,
      life: isKen ? 1.5 : 0.8,
      upward: isKen ? 1 : 0.5,
    });
  }

  render() {
    const renderer = this.renderer;
    renderer.begin();

    const proj = this.camera.proj.m;
    const view = this.camera.view.m;
    const light = {
      dir: [0.3, 1, 0.5],
      color: [1, 1, 0.95],
      ambient: [0.15, 0.15, 0.2],
      fogColor: [0.04, 0.04, 0.08],
      fogDensity: 0.012,
    };

    // Ground
    const m0 = Mat4.identity();
    renderer.setMainMatrices(proj, view, m0, compileNormalMatrix(m0), light);
    renderer.drawMesh(this.meshes.ground);

    // Arena
    for (const node of this.arenaNodes) {
      const m = node.worldMatrix;
      renderer.setMainMatrices(proj, view, m, compileNormalMatrix(m), light);
      renderer.drawMesh(node.mesh);
    }

    // Player
    {
      const p = this.player;
      const bodyM = Mat4.composition(p.position, Quat.fromAxisAngle(new Vec3(0,1,0), p.facing), new Vec3(0.4, 0.8, 0.4));
      renderer.setMainMatrices(proj, view, bodyM, compileNormalMatrix(bodyM), light);
      renderer.drawMesh(this.meshes.box);

      const swordM = Mat4.composition(
        Vec3.add(p.position, new Vec3(Math.sin(p.facing + 0.5) * 0.4, 0.4, Math.cos(p.facing + 0.5) * 0.4)),
        Quat.fromAxisAngle(new Vec3(0,1,0), p.facing),
        new Vec3(1, 1, 1)
      );
      renderer.setMainMatrices(proj, view, swordM, compileNormalMatrix(swordM), light);
      renderer.drawMesh(this.meshes.sword);
    }

    // Boss
    {
      const b = this.boss;
      const s = b.enraged ? 1.2 : 1.0;
      const bodyM = Mat4.composition(
        b.position,
        Quat.fromAxisAngle(new Vec3(0,1,0), b.facing),
        new Vec3(0.5 * s, 1.0 * s, 0.5 * s)
      );
      const bossLight = { ...light,
        tintR: b.enraged ? 1.4 : 1,
        tintG: b.enraged ? 0.6 : 1,
        tintB: b.enraged ? 0.6 : 1,
        tintA: b.hitFlash > 0 ? 1 : 0.95
      };
      renderer.setMainMatrices(proj, view, bodyM, compileNormalMatrix(bodyM), bossLight);
      renderer.drawMesh(this.meshes.box);

      const swordM = Mat4.composition(
        Vec3.add(b.position, new Vec3(Math.sin(b.facing + 0.5) * 0.5, 0.5, Math.cos(b.facing + 0.5) * 0.5)),
        Quat.fromAxisAngle(new Vec3(0,1,0), b.facing),
        new Vec3(s, s, s)
      );
      renderer.setMainMatrices(proj, view, swordM, compileNormalMatrix(swordM), bossLight);
      renderer.drawMesh(this.meshes.sword);
    }

    // AOE warning
    if (this.boss.aoeWarning) {
      const w = this.boss.aoeWarning;
      const warnM = Mat4.composition(w.pos, Quat.identity(), new Vec3(w.radius, 0.05, w.radius));
      const warnLight = { ...light, tintR: 1, tintG: 0.2, tintB: 0.2, tintA: 0.4 };
      renderer.setMainMatrices(proj, view, warnM, compileNormalMatrix(warnM), warnLight);
      renderer.drawMesh(this.meshes.box);
    }

    // Particles
    if (this.particles.count > 0) {
      renderer.drawParticles(this.particles.interleaved, this.particles.count);
    }

    renderer.end();
    this._updateHUD();
  }

  _updateHUD() {
    const b = document.getElementById('boss-hud');
    const p = document.getElementById('player-hud');
    const t = document.getElementById('tower-hud');
    if (!b) return;

    b.style.display = 'block';
    p.style.display = 'block';
    t.style.display = 'block';

    document.getElementById('boss-name').textContent = this.boss.name;
    document.getElementById('boss-hp').style.width = Math.max(0, (this.boss.hp / this.boss.maxHp) * 100) + '%';
    document.getElementById('boss-posture').style.width = Math.min(100, (this.boss.posture / this.boss.maxPosture) * 100) + '%';
    document.getElementById('player-hp').style.width = Math.max(0, (this.player.hp / this.player.maxHp) * 100) + '%';
    document.getElementById('player-posture').style.width = Math.min(100, (this.player.posture / this.player.maxPosture) * 100) + '%';
    document.getElementById('tower-floor').textContent = 'Floor ' + this.floor;
    const m = Math.floor(this.gameTime / 60), s = Math.floor(this.gameTime % 60);
    document.getElementById('tower-time').textContent = m + ':' + (s < 10 ? '0' : '') + s;
  }
}
