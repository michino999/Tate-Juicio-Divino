// ==========================================================
// MAPA DEL SANTUARIO (tu dibujo) — parche para Tate: Juicio Divino
// Se carga DESPUÉS del script principal. No borra nada del juego:
// envuelve métodos existentes y, si mapa.jpg no carga, el juego
// sigue usando el plano dibujado por código como antes.
// ==========================================================

// Regiones de tu dibujo (valores de 0 a 1 sobre la imagen recortada)
const REGIONES_PLANO = {
  cielo:       { x: 0.10, y: 0.03, w: 0.80, h: 0.24 },
  escalera:    { x: 0.08, y: 0.27, w: 0.84, h: 0.18 },
  michilandia: { x: 0.08, y: 0.45, w: 0.84, h: 0.16 },
  michiferno:  { x: 0.08, y: 0.61, w: 0.86, h: 0.13 },
  abismo:      { x: 0.02, y: 0.74, w: 0.96, h: 0.24 }
};
const ORDEN_PLANO = ['cielo', 'escalera', 'michilandia', 'michiferno', 'abismo'];

// 1) Las imágenes se cargan junto con el resto de recursos
const _preMundo = MundoScene.prototype.preload;
MundoScene.prototype.preload = function () {
  _preMundo.call(this);
  if (!this.textures.exists('planoImg')) this.load.image('planoImg', 'mapa.jpg');
  if (!this.textures.exists('planoOscuro')) this.load.image('planoOscuro', 'mapa_oscuro.jpg');
};

// 2) Partida nueva: solo conoces Michilandia; el Cartógrafo vende el resto
const _estadoInicial = crearEstadoInicial;
crearEstadoInicial = function () {
  const e = _estadoInicial();
  e.mapas = { michilandia: true, abismo: false, michiferno: false, escalera: false, cielo: false };
  return e;
};

// 3) Fondo de cada zona = el trozo de tu dibujo que le corresponde
const _parallaxOriginal = MundoScene.prototype.crearParallax;
MundoScene.prototype.crearParallax = function (cfg) {
  const r = REGIONES_PLANO[this.zonaKey];
  if (!r || !this.textures.exists('planoOscuro')) return _parallaxOriginal.call(this, cfg);
  const tex = this.textures.get('planoOscuro');
  tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
  const T = tex.getSourceImage();
  const cx = r.x * T.width, cy = r.y * T.height, cw = r.w * T.width, ch = r.h * T.height;
  const esc = Math.max(1700 / cw, 720 / ch);
  this.add.image(-cx * esc, -cy * esc, 'planoOscuro')
    .setOrigin(0, 0).setScale(esc).setCrop(cx, cy, cw, ch)
    .setScrollFactor(0.35).setDepth(1).setTint(cfg.tint).setAlpha(0.5)
    .setBlendMode(Phaser.BlendModes.ADD);
};

// 4) Pantalla de mapa [Tab]: tu dibujo con niebla, zona actual y posición de Tate
const _modalOriginal = MundoScene.prototype.crearModalMapa;
MundoScene.prototype.crearModalMapa = function () {
  _modalOriginal.call(this);
  if (!this.textures.exists('planoImg')) return;
  const tex = this.textures.get('planoImg');
  tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
  const T = tex.getSourceImage();
  const h = 440, w = h * T.width / T.height, x = 250, y = 50;
  this.modalMapa.list[1].setVisible(false); // oculta el plano dibujado por código
  const img = this.add.image(x, y, 'planoImg').setOrigin(0, 0).setDisplaySize(w, h);
  this.planoRect = { x, y, w, h };
  this.planoFog = this.add.graphics();
  this.planoPunto = this.add.circle(0, 0, 5, 0xf56565).setStrokeStyle(2, 0xffffff);
  this.planoLista = this.add.text(135, 270, '', {
    fontSize: '12px', fill: '#e2e8f0', align: 'left', lineSpacing: 8
  }).setOrigin(0.5);
  this.modalMapa.add([img, this.planoFog, this.planoPunto, this.planoLista]);
};

MundoScene.prototype.refrescarPlano = function () {
  if (!this.planoFog) return;
  const I = this.planoRect, g = this.planoFog;
  g.clear();
  const lineas = [];
  ORDEN_PLANO.forEach(z => {
    const r = REGIONES_PLANO[z];
    const rx = I.x + r.x * I.w, ry = I.y + r.y * I.h, rw = r.w * I.w, rh = r.h * I.h;
    const actual = z === this.zonaKey;
    const visible = this.estado.mapas[z] || actual;
    if (!visible) { g.fillStyle(0x060913, 0.88); g.fillRect(rx, ry, rw, rh); }
    g.lineStyle(actual ? 3 : 1, actual ? 0xf6e05e : 0x4a5568, actual ? 1 : 0.7);
    g.strokeRect(rx, ry, rw, rh);
    lineas.push(`${actual ? '▶' : (visible ? '✅' : '🔒')} ${ZONAS[z].corto}`);
  });
  this.planoLista.setText(lineas.join('\n'));
};

const _alternarMapa = MundoScene.prototype.alternarMapa;
MundoScene.prototype.alternarMapa = function () {
  _alternarMapa.call(this);
  if (this.mapaAbierto) this.refrescarPlano();
};

// 5) El punto rojo sigue a Tate dentro de la zona actual
const _updateMundo = MundoScene.prototype.update;
MundoScene.prototype.update = function (time, delta) {
  _updateMundo.call(this, time, delta);
  if (this.mapaAbierto && this.planoPunto && this.planoRect) {
    const r = REGIONES_PLANO[this.zonaKey], I = this.planoRect;
    if (!r) return;
    this.planoPunto.setPosition(
      I.x + (r.x + Phaser.Math.Clamp(this.tate.x / this.MUNDO_W, 0, 1) * r.w) * I.w,
      I.y + (r.y + Phaser.Math.Clamp(this.tate.y / this.MUNDO_H, 0, 1) * r.h) * I.h
    );
    this.planoPunto.setAlpha(0.55 + 0.45 * Math.abs(Math.sin(time / 260)));
  }
};
