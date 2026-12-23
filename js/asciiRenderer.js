import * as THREE from 'three';

// Expressive, high-contrast ASCII ramp: delicate shadow dots -> airy midtones -> luminous glowing blooms
const RAMP_STR = ' .·:-=+*#%@';

function buildGlyphAtlas(chars) {
  const cellW = 64;
  const cellH = 96;
  const count = chars.length;

  const canvas = document.createElement('canvas');
  canvas.width = cellW * count;
  canvas.height = cellH;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';
  ctx.font = '800 62px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let i = 0; i < count; i++) {
    const cx = i * cellW + cellW * 0.5;
    const cy = cellH * 0.53;
    ctx.strokeText(chars[i], cx, cy);
    ctx.fillText(chars[i], cx, cy);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

const VERT_SRC = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FRAG_SRC = /* glsl */ `
  precision highp float;

  uniform sampler2D uScene;
  uniform sampler2D uAtlas;
  uniform vec2 uGrid;
  uniform float uCharCount;
  uniform float uTime;

  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  vec3 toSRGB(vec3 lin) {
    return pow(max(lin, vec3(0.0)), vec3(1.0 / 2.2));
  }

  // Boost color richness in LINEAR space BEFORE gamma so pastel pinks NEVER wash out to white-grey!
  vec3 vividLinearToSRGB(vec3 lin) {
    float g = dot(lin, vec3(0.2126, 0.7152, 0.0722));
    vec3 satLin = max(mix(vec3(g), lin, 1.95), vec3(0.0));
    vec3 mapped = satLin / (satLin + vec3(0.52)) * 1.48;
    return clamp(toSRGB(mapped), 0.0, 1.0);
  }

  void main() {
    vec2 cellIdx = floor(vUv * uGrid);
    vec2 cellLocal = fract(vUv * uGrid);
    vec2 cellCenter = (cellIdx + 0.5) / uGrid;

    vec2 stepUv = 0.80 / uGrid;
    vec4 c0 = texture2D(uScene, cellCenter);
    vec4 cL = texture2D(uScene, cellCenter + vec2(-stepUv.x, 0.0));
    vec4 cR = texture2D(uScene, cellCenter + vec2( stepUv.x, 0.0));
    vec4 cU = texture2D(uScene, cellCenter + vec2(0.0,  stepUv.y));
    vec4 cD = texture2D(uScene, cellCenter + vec2(0.0, -stepUv.y));

    vec3 bg = vec3(0.047, 0.043, 0.051); // #0c0b0d velvet backdrop

    // Empty background -> delicate twinkling stars ('.' and '+')
    if (c0.a < 0.08) {
      float rnd = hash21(cellIdx);
      if (rnd > 0.9925) {
        float phase = rnd * 62.8318;
        float speed = 0.7 + fract(rnd * 17.3) * 1.4;
        float twinkle = 0.22 + 0.48 * (0.5 + 0.5 * sin(uTime * speed + phase));
        float starIdx = rnd > 0.9968 ? 6.0 : 1.0; // '+' or '.'
        vec2 atlasUv = vec2((starIdx + clamp(cellLocal.x, 0.03, 0.97)) / uCharCount, cellLocal.y);
        float mask = smoothstep(0.16, 0.56, texture2D(uAtlas, atlasUv).r);
        vec3 starCol = vec3(0.96, 0.91, 0.88) * twinkle;
        gl_FragColor = vec4(mix(bg, starCol, mask), 1.0);
        return;
      }
      gl_FragColor = vec4(bg, 1.0);
      return;
    }

    vec3 col = vividLinearToSRGB(c0.rgb);
    vec3 colL = vividLinearToSRGB(cL.rgb);
    vec3 colR = vividLinearToSRGB(cR.rgb);
    vec3 colU = vividLinearToSRGB(cU.rgb);
    vec3 colD = vividLinearToSRGB(cD.rgb);

    // Directional Sobel gradient + unsharp detail for razor-sharp petal spirals & vase volume!
    vec3 gx = colR - colL;
    vec3 gy = colU - colD;
    float sobel = length(gx) + length(gy);
    vec3 avgN = (colL + colR + colU + colD) * 0.25;
    vec3 detail = col - avgN;
    vec3 sharpCol = clamp(col + detail * 1.25, 0.0, 1.0);

    // Separate translucent frosted paper wrap from vivid petals, buds & stems
    float maxC = max(sharpCol.r, max(sharpCol.g, sharpCol.b));
    float minC = min(sharpCol.r, min(sharpCol.g, sharpCol.b));
    float chroma = maxC - minC;
    float rawLum = dot(sharpCol, vec3(0.299, 0.587, 0.114));
    float isVeil = smoothstep(0.11, 0.025, chroma) * (1.0 - smoothstep(0.84, 0.95, rawLum)) * smoothstep(0.99, 0.50, c0.a);

    // Sculptural 3D contrast curve: deep shadows drop cleanly to '·:-', lit petal rims & vase speculars blaze '#%@'!
    float sculptural = smoothstep(0.08, 0.96, pow(rawLum, 1.42));
    float tone = clamp(0.06 + sculptural * 0.88 + sobel * 0.28, 0.06, 0.99);
    tone = mix(tone, tone * 0.34, isVeil);

    float gIdx = clamp(floor(tone * (uCharCount - 1.0) + 0.5), 1.0, uCharCount - 1.0);

    float localX = clamp(cellLocal.x, 0.03, 0.97);
    float localY = clamp(cellLocal.y, 0.02, 0.98);
    vec2 atlasUv = vec2((gIdx + localX) / uCharCount, localY);
    float glyphMask = smoothstep(0.15, 0.55, texture2D(uAtlas, atlasUv).r);

    // Final vivid OLED glow color (lush rose-pink, warm cream, bright emerald, crisp white)
    float grey = dot(sharpCol, vec3(0.3333));
    vec3 vivid = clamp(mix(vec3(grey), sharpCol, 1.35) * (0.76 + 0.42 * tone), 0.0, 1.0);
    vivid *= mix(1.0, 0.56, isVeil);

    // Soft luminous 15% floral halo behind crisp characters gives sculptural depth on mobile & desktop!
    vec3 cellBg = mix(bg, vivid * 0.16, clamp(c0.a, 0.0, 1.0) * (1.0 - isVeil * 0.75));
    vec3 outCol = mix(cellBg, vivid, glyphMask * clamp(c0.a * 1.35, 0.0, 1.0));
    gl_FragColor = vec4(outCol, 1.0);
  }
`;

export class AsciiRenderer {
  constructor() {
    this.density = 'medium'; // 'coarse' | 'medium' | 'fine'
    this.viewW = 400;
    this.viewH = 500;
    this.cols = 100;
    this.rows = 64;

    this.atlasTex = buildGlyphAtlas(RAMP_STR);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        const fresh = buildGlyphAtlas(RAMP_STR);
        this.atlasTex.dispose();
        this.atlasTex = fresh;
        this.material.uniforms.uAtlas.value = fresh;
      });
    }
    this.target = null;

    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uScene: { value: null },
        uAtlas: { value: this.atlasTex },
        uGrid: { value: new THREE.Vector2(100, 64) },
        uCharCount: { value: RAMP_STR.length },
        uTime: { value: 0 },
      },
      vertexShader: VERT_SRC,
      fragmentShader: FRAG_SRC,
      depthTest: false,
      depthWrite: false,
    });

    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.postScene.add(quad);
  }

  setDensity(level) {
    this.density = level;
    this.resize(this.viewW, this.viewH);
  }

  resize(viewW, viewH) {
    this.viewW = Math.max(120, Math.round(viewW));
    this.viewH = Math.max(120, Math.round(viewH));

    const isMobile = this.viewW < 540;
    // Higher crisp resolution on Retina mobile so every rose, ranunculus & vase silhouette reads unmistakably!
    const baseCell =
      this.density === 'coarse'
        ? (isMobile ? 7.6 : 10.2)
        : this.density === 'fine'
        ? (isMobile ? 4.2 : 5.6)
        : (isMobile ? 5.6 : 7.6);

    const cellW = baseCell * 0.62;
    const cellH = baseCell * 1.02;

    this.cols = Math.max(62, Math.min(230, Math.floor(this.viewW / cellW)));
    this.rows = Math.max(42, Math.min(150, Math.floor(this.viewH / cellH)));
    this.material.uniforms.uGrid.value.set(this.cols, this.rows);

    const rtW = Math.min(1024, this.cols * 2);
    const rtH = Math.min(1024, this.rows * 2);

    if (this.target) this.target.dispose();
    this.target = new THREE.WebGLRenderTarget(rtW, rtH, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
    });
    this.material.uniforms.uScene.value = this.target.texture;
  }

  render(webglRenderer, scene, camera, timeSec = 0) {
    if (!this.target) return;

    const prevClearAlpha = webglRenderer.getClearAlpha();
    const prevClearColor = new THREE.Color();
    webglRenderer.getClearColor(prevClearColor);

    webglRenderer.setRenderTarget(this.target);
    webglRenderer.setClearColor(0x000000, 0);
    webglRenderer.clear();
    webglRenderer.render(scene, camera);

    webglRenderer.setRenderTarget(null);
    webglRenderer.setClearColor(0x0c0b0d, 1);
    webglRenderer.clear();
    this.material.uniforms.uTime.value = timeSec;
    webglRenderer.render(this.postScene, this.postCamera);

    webglRenderer.setClearColor(prevClearColor, prevClearAlpha);
  }

  dispose() {
    if (this.target) this.target.dispose();
    this.atlasTex.dispose();
    this.material.dispose();
  }
}
