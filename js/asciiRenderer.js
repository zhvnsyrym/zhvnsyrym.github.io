import * as THREE from 'three';

// Crisp editorial ASCII ramp with balanced density steps (zero visual clipping)
const RAMP_STR = ' .,:;+*=%#@';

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
  ctx.lineWidth = 2.4;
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

  void main() {
    vec2 cellIdx = floor(vUv * uGrid);
    vec2 cellLocal = fract(vUv * uGrid);
    vec2 cellCenter = (cellIdx + 0.5) / uGrid;

    vec2 stepUv = 0.72 / uGrid;
    vec4 c0 = texture2D(uScene, cellCenter);
    vec4 cL = texture2D(uScene, cellCenter + vec2(-stepUv.x, 0.0));
    vec4 cR = texture2D(uScene, cellCenter + vec2( stepUv.x, 0.0));
    vec4 cU = texture2D(uScene, cellCenter + vec2(0.0,  stepUv.y));
    vec4 cD = texture2D(uScene, cellCenter + vec2(0.0, -stepUv.y));

    vec3 bg = vec3(0.047, 0.043, 0.051); // #0c0b0d velvet backdrop

    // Empty background -> delicate twinkling ambient stars ('.' and '+')
    if (c0.a < 0.08) {
      float rnd = hash21(cellIdx);
      if (rnd > 0.991) {
        float phase = rnd * 62.8318;
        float speed = 0.7 + fract(rnd * 17.3) * 1.4;
        float twinkle = 0.22 + 0.45 * (0.5 + 0.5 * sin(uTime * speed + phase));
        float starIdx = rnd > 0.9962 ? 5.0 : 1.0; // '+' or '.'
        vec2 atlasUv = vec2((starIdx + clamp(cellLocal.x, 0.03, 0.97)) / uCharCount, cellLocal.y);
        float mask = smoothstep(0.18, 0.60, texture2D(uAtlas, atlasUv).r);
        vec3 starCol = vec3(0.96, 0.91, 0.88) * twinkle;
        gl_FragColor = vec4(mix(bg, starCol, mask), 1.0);
        return;
      }
      gl_FragColor = vec4(bg, 1.0);
      return;
    }

    // Filmic rolloff + sRGB conversion (preserves silky shading & pastel hues without clipping to white!)
    vec3 col = toSRGB(c0.rgb / (c0.rgb + vec3(0.48)) * 1.42);
    vec3 rawN = (cL.rgb + cR.rgb + cU.rgb + cD.rgb) * 0.25;
    vec3 avgN = toSRGB(rawN / (rawN + vec3(0.48)) * 1.42);

    // Local contrast sharpening makes individual spiral roses, petals & stems pop crisply
    vec3 detail = col - avgN;
    vec3 sharpCol = clamp(col + detail * 1.05, 0.0, 1.0);

    // Detect translucent/neutral vellum wrapping vs vivid blossoms/stems
    float maxC = max(sharpCol.r, max(sharpCol.g, sharpCol.b));
    float minC = min(sharpCol.r, min(sharpCol.g, sharpCol.b));
    float chroma = maxC - minC;
    float rawLum = dot(sharpCol, vec3(0.299, 0.587, 0.114));
    float isVeil = smoothstep(0.09, 0.025, chroma) * (1.0 - smoothstep(0.86, 0.96, rawLum));

    float edge = length(detail);

    // Crisp wide dynamic range across all 10 visible ASCII glyphs (never dim dust, never solid @ wall)
    float tone = clamp(0.12 + pow(rawLum, 1.15) * 0.88 + edge * 0.26, 0.08, 0.99);
    // Keep sheer paper veil in delicate lacy symbols ('.', ':', '-') so blooms pop boldly in front!
    tone = mix(tone, tone * 0.36, isVeil);

    float gIdx = clamp(floor(tone * (uCharCount - 1.0) + 0.5), 1.0, uCharCount - 1.0);

    float localX = clamp(cellLocal.x, 0.03, 0.97);
    float localY = clamp(cellLocal.y, 0.02, 0.98);
    vec2 atlasUv = vec2((gIdx + localX) / uCharCount, localY);
    // Crisp high-contrast glyph alpha so every character glows vividly even at fine density!
    float glyphMask = smoothstep(0.16, 0.58, texture2D(uAtlas, atlasUv).r);

    // Rich hue-preserving saturation lift: baby pink -> glowing rose pink, leaves -> bright emerald!
    float grey = dot(sharpCol, vec3(0.3333));
    vec3 chromaBoosted = mix(vec3(grey), sharpCol, 2.35);
    float peak = max(1.0, max(chromaBoosted.r, max(chromaBoosted.g, chromaBoosted.b)));
    vec3 vivid = clamp((chromaBoosted / peak) * 1.15, 0.0, 1.0);
    vivid *= mix(1.0, 0.52, isVeil);

    // Subtle soft velvet under-tint (10%) anchors 3D volume behind crisp glowing characters
    vec3 cellBg = mix(bg, vivid * 0.10, clamp(c0.a, 0.0, 1.0) * (1.0 - isVeil * 0.7));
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

    const isMobile = this.viewW < 520;
    // Crisp, unmistakably readable ASCII typography (exact TikTok viral sweet spot!)
    const baseCell =
      this.density === 'coarse'
        ? (isMobile ? 10.4 : 12.6)
        : this.density === 'fine'
        ? (isMobile ? 6.2 : 7.4)
        : (isMobile ? 8.0 : 9.8);

    const cellW = baseCell * 0.64;
    const cellH = baseCell * 1.02;

    this.cols = Math.max(46, Math.min(200, Math.floor(this.viewW / cellW)));
    this.rows = Math.max(30, Math.min(130, Math.floor(this.viewH / cellH)));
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
