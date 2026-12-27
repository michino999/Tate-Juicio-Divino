// ---------- 1. MAPA NUEVO ----------
const MAPA = {
  michilandia: { p: [[8,18],[13,15],[18,12],[27,18],[32,15],[40,18],[44,15],[48,12],[54,15]], h: [], plumas: [[18,12],[48,12]] },
  abismo:      { p: [[7,18],[12,15],[17,12],[22,9],[28,12],[33,15],[39,18],[44,15],[49,12]], h: [15,25,36], plumas: [[22,9],[49,12]] },
  michiferno:  { p: [[8,18],[13,15],[19,15],[25,12],[31,9],[37,12],[43,15],[49,18]], h: [11,17,23,29,35,41], plumas: [[31,9],[19,15]] },
  escalera:    { p: [[7,18],[12,15],[17,12],[22,9],[27,6],[33,9],[39,12],[45,9],[50,12]], h: [15,30,42], plumas: [[27,6],[45,9]] },
  cielo:       { p: [[8,18],[13,15],[18,12],[24,9],[30,6],[36,9],[42,12],[48,15]], h: [12,27,39], plumas: [[30,6],[42,12]] }
};
Object.entries(MAPA).forEach(([k, m]) => {
  ZONAS[k].plats = m.p.map(([c, f]) => gxy(c, f));
  ZONAS[k].peligros = m.h.map(c => [c * GRID, 857]);
});

// ---------- 2. JUICIO (combo) Y PLUMAS DE BLANCO ----------
let juicio = 0;
const danoBase = calcularDanoEspada;
calcularDanoEspada = (e) => Math.round(danoBase(e) * (1 + 0.08 * juicio + 0.03 * (e.plumas || []).length));

// Arregla la curación infinita al quitar y poner el Corazón Miaucero
const vidaBase = recalcularVidaMax;
recalcularVidaMax = (e, curar = true) => vidaBase(e, curar && e.vida >= e.vidaMax);

// Conserva las plumas al guardar y cargar partida
const sanearBase = sanearEstado;
sanearEstado = (st) => {
  const r = sanearBase(st);
  r.plumas = Array.isArray(st && st.plumas) ? st.plumas : [];
  return r;
};

// ---------- 3. PODERES NUEVOS: REFLEJO [F] Y ECO DE BLANCO [G] ----------
function prepararPoderes(s) {
  s.parryHasta = 0; s.parryListo = 0; s.escudo = 0; s.eco = null;
  s.teclaF = s.input.keyboard.addKey('F');
  s.teclaG = s.input.keyboard.addKey('G');
  s.txtJuicio = s.add.text(58, 68, '', { fontSize: '11px', fill: '#90cdf4', stroke: '#000', strokeThickness: 3 }).setScrollFactor(0).setDepth(30);
  [[625, 445, 'ECO', () => usarEco(s)], [625, 370, 'REFLEJO', () => usarReflejo(s)]].forEach(([x, y, t, fn]) => {
    const c = s.add.circle(x, y, 26, 0x1a202c, 0.6).setStrokeStyle(2, 0x90cdf4).setInteractive();
    const l = s.add.text(x, y, t, { fontSize: '10px', fill: '#fff' }).setOrigin(0.5);
    c.on('pointerdown', fn);
    s.grupoTactil.add([c, l]);
  });
  s.grupoTactil.list.forEach(o => o.setScrollFactor(0)); // botones táctiles con cámara en movimiento
}

function usarReflejo(s) {
  if (s.time.now < s.parryListo) return;
  s.parryHasta = s.time.now + 230;
  s.parryListo = s.time.now + 700;
  const aro = s.add.circle(s.tate.x, s.tate.y, 44).setStrokeStyle(4, 0x90cdf4).setDepth(20);
  s.tweens.add({ targets: aro, scale: 1.8, alpha: 0, duration: 230, onComplete: () => aro.destroy() });
}

function usarEco(s) {
  if (!s.eco) {
    s.eco = s.add.sprite(s.tate.x, s.tate.y, 'blanco').setAlpha(0.6).setDepth(9);
    const mio = s.eco;
    s.time.delayedCall(5000, () => { if (s.eco === mio) { mio.destroy(); s.eco = null; } });
    return;
  }
  s.tate.body.reset(s.eco.x, s.eco.y);
  s.eco.destroy(); s.eco = null;
  s.escudo = s.time.now + 400;
  AudioRetro.tormenta();
  const dano = calcularDanoEspada(s.estado) * 2;
  if (s.jefe) {
    if (s.jefe.active && Phaser.Math.Distance.Between(s.tate.x, s.tate.y, s.jefe.x, s.jefe.y) < 170) s.danarJefe(dano, true);
  } else {
    [...s.enemigos.getChildren()].forEach(e => {
      if (e.active && Phaser.Math.Distance.Between(s.tate.x, s.tate.y, e.x, e.y) < 130) s.danarEnemigo(e, dano, s.tate.x);
    });
  }
}

function reflejar(s, grupo) {
  [...grupo.getChildren()].forEach(p => {
    if (!p.active || Phaser.Math.Distance.Between(p.x, p.y, s.tate.x, s.tate.y) > 85) return;
    const blanco = s.jefe || s.enemigos.getChildren().filter(e => e.active)
      .sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];
    const bala = s.add.image(p.x, p.y, 'orbeAzul').setTint(0xffffff).setDepth(20);
    p.destroy();
    s.estado.alma = Math.min(100, s.estado.alma + 20);
    AudioRetro.pogo();
    s.actualizarHUD();
    if (!blanco) { bala.destroy(); return; }
    s.tweens.add({ targets: bala, x: blanco.x, y: blanco.y, duration: 220, onComplete: () => {
      bala.destroy();
      if (!blanco.active) return;
      if (s.jefe) s.danarJefe(160, true); else s.danarEnemigo(blanco, 160, s.tate.x);
    } });
  });
}

// ---------- 4. GUARDIANES CON ATAQUES NUEVOS ----------
function ataquesExtra(s, delta) {
  s.enemigos.getChildren().forEach(e => {
    if (!e.active || !e.esJefe) return;
    if (e.idx === 2 && e.body.touching.down && e.body.velocity.y >= 0) e.setVelocityX(0);
    const furioso = e.hp < e.hpMax / 2;
    e.extra = (e.extra || 0) + delta;
    if (e.extra < (furioso ? 2800 : 4200) || Math.abs(e.x - s.tate.x) > 640) return;
    e.extra = 0;
    AudioRetro.telegrafo();
    const xs = [-140, 0, 140].map(d => s.tate.x + d);
    const y = s.tate.y - 340;
    xs.forEach(x => {
      const aviso = s.add.rectangle(x, y + 190, 14, 380, ZONAS[s.zonaKey].color, 0.25);
      s.tweens.add({ targets: aviso, alpha: 0, duration: 650, onComplete: () => aviso.destroy() });
    });
    s.time.delayedCall(650, () => {
      if (!e.active) return;
      xs.forEach(x => {
        const l = s.proyEne.create(x, y, 'lanzaCielo').setTint(ZONAS[s.zonaKey].color).setVelocityY(430);
        s.time.delayedCall(1400, () => { if (l.active) l.destroy(); });
      });
      if (furioso) for (let i = 0; i < 8; i++) {
        const o = s.proyEne.create(e.x, e.y, 'orbeAzul');
        s.physics.velocityFromRotation(i * Math.PI / 4, 240, o.body.velocity);
        s.time.delayedCall(1700, () => { if (o.active) o.destroy(); });
      }
    });
  });
}

// ---------- 5. CONEXIÓN CON TUS ESCENAS ----------
[MundoScene, ArenaJefeScene].forEach(Clase => {
  const P = Clase.prototype;
  const { create, update, recibirDano, atacar } = P;

  P.create = function () {
    const add = this.physics.add, overlap = add.overlap;
    if (Clase === ArenaJefeScene) // evita que el Rayo borre al Serafín
      add.overlap = (a, ...r) => (a === this.rayosTate || a === this.tormentasTate) ? null : overlap.call(add, a, ...r);
    create.call(this);
    add.overlap = overlap;
    prepararPoderes(this);
    if (Clase === ArenaJefeScene) {
      this.SUELO_Y = 500;
      const pilar = this.pilaresJefe.create.bind(this.pilaresJefe);
      this.pilaresJefe.create = (x, y, k) => pilar(x, 270, k);
      return;
    }
    this.enemigos.children.iterate = (cb) => [...this.enemigos.getChildren()].forEach(e => cb(e));
    this.estado.plumas = this.estado.plumas || [];
    MAPA[this.zonaKey].plumas.forEach(([c, f]) => {
      const id = `${this.zonaKey}_${c}`;
      if (this.estado.plumas.includes(id)) return;
      const pl = this.physics.add.staticImage(c * GRID, f * GRID - 34, 'chispa').setScale(2, 5).refreshBody().setAngle(20);
      this.physics.add.overlap(this.tate, pl, () => {
        pl.destroy();
        this.estado.plumas.push(id);
        this.estado.monedas += 25;
        AudioRetro.faseUp();
        guardarPartida(this.estado);
        this.actualizarHUD();
        this.dialogar(`🪶 Pluma de Blanco ${this.estado.plumas.length}/10: +3% de daño y +25 🪙`);
      });
    });
  };

  P.update = function (time, delta) {
    update.call(this, time, delta);
    if (this.fin || this.mapaAbierto || this.amuletosAbierto) return;
    if (Phaser.Input.Keyboard.JustDown(this.teclaF)) usarReflejo(this);
    if (Phaser.Input.Keyboard.JustDown(this.teclaG)) usarEco(this);
    if (this.time.now < this.parryHasta) {
      if (this.jefe) { reflejar(this, this.proyJefe); reflejar(this, this.ondasJefe); }
      else reflejar(this, this.proyEne);
    }
    if (!this.jefe) ataquesExtra(this, delta);
    this.txtJuicio.setText(`⚖️ Juicio x${juicio}  🪶 ${(this.estado.plumas || []).length}/10   [F] Reflejo  [G] Eco`);
  };

  P.recibirDano = function (cant, x) {
    if (this.time.now < this.escudo || this.time.now < this.parryHasta) return;
    if (!this.invulnerable && !this.enDash && !this.estado.modoDios) juicio = 0;
    recibirDano.call(this, cant, x);
  };

  P.atacar = function (dir) {
    if (Clase === MundoScene && dir === 'abj' && !this.estado.habilidades.pogo) dir = this.mirandoDer ? 'der' : 'izq';
    atacar.call(this, dir);
  };

  const golpe = Clase === MundoScene ? 'danarEnemigo' : 'danarJefe';
  const original = P[golpe];
  P[golpe] = function (...args) {
    juicio = Math.min(5, juicio + 1);
    original.apply(this, args);
  };

  P.hitstop = function (ms) {
    if (this.physics.world.isPaused) return;
    this.physics.world.pause();
    setTimeout(() => {
      if (this.scene.isActive() && !this.mapaAbierto && !this.amuletosAbierto) this.physics.world.resume();
    }, ms);
  };
});

['alternarMapa', 'alternarAmuletos'].forEach(n => {
  const f = MundoScene.prototype[n];
  MundoScene.prototype[n] = function () {
    f.call(this);
    if (this.mapaAbierto || this.amuletosAbierto) this.physics.world.pause();
    else this.physics.world.resume();
  };
});

const terminarBase = ArenaJefeScene.prototype.terminar;
ArenaJefeScene.prototype.terminar = function (victoria) {
  this.estado.vida = this.estado.vidaMax;
  terminarBase.call(this, victoria);
};
