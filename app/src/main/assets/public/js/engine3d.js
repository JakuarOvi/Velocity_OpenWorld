// ============================================================================
// engine3d.js — Hardware-accelerated WebGL2 3D Engine (Three.js-style API)
// ============================================================================

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const wrapAngle = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

export function mat4Identity(out = new Float32Array(16)) {
  out.fill(0);
  out[0] = out[5] = out[10] = out[15] = 1;
  return out;
}

export function mat4Perspective(out, fovyRad, aspect, near, far) {
  const f = 1.0 / Math.tan(fovyRad * 0.5);
  const nf = 1 / (near - far);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

export function mat4LookAt(out, ex, ey, ez, cx, cy, cz, ux = 0, uy = 1, uz = 0) {
  let zx = ex - cx, zy = ey - cy, zz = ez - cz;
  let len = Math.hypot(zx, zy, zz) || 1;
  zx /= len; zy /= len; zz /= len;
  let xx = uy * zz - uz * zy;
  let xy = uz * zx - ux * zz;
  let xz = ux * zy - uy * zx;
  len = Math.hypot(xx, xy, xz) || 1;
  xx /= len; xy /= len; xz /= len;
  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;
  out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
  out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
  out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
  out[12] = -(xx * ex + xy * ey + xz * ez);
  out[13] = -(yx * ex + yy * ey + yz * ez);
  out[14] = -(zx * ex + zy * ey + zz * ez);
  out[15] = 1;
  return out;
}

export function mat4TRS(out, x, y, z, rx, ry, rz, sx, sy, sz) {
  const cx = Math.cos(rx), sinx = Math.sin(rx);
  const cy = Math.cos(ry), siny = Math.sin(ry);
  const cz = Math.cos(rz), sinz = Math.sin(rz);
  // Y * X * Z rotation order
  const m00 = cy * cz + siny * sinx * sinz;
  const m01 = cz * siny * sinx - cy * sinz;
  const m02 = cx * siny;
  const m10 = cx * sinz;
  const m11 = cx * cz;
  const m12 = -sinx;
  const m20 = -cz * siny + cy * sinx * sinz;
  const m21 = cy * cz * sinx + siny * sinz;
  const m22 = cy * cx;
  out[0] = m00 * sx; out[1] = m10 * sx; out[2] = m20 * sx; out[3] = 0;
  out[4] = m01 * sy; out[5] = m11 * sy; out[6] = m21 * sy; out[7] = 0;
  out[8] = m02 * sz; out[9] = m12 * sz; out[10] = m22 * sz; out[11] = 0;
  out[12] = x; out[13] = y; out[14] = z; out[15] = 1;
  return out;
}

export function mat4Mul(out, a, b) {
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
    out[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
    out[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    out[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return out;
}

// Procedural geometry builder (11 floats/vertex: pos3, norm3, uv2, col3)
export class GeoBuilder {
  constructor() {
    this.v = [];
    this.idx = [];
  }
  addBox(cx, cy, cz, w, h, d, r = 1, g = 1, b = 1, uvScale = 1) {
    const hw = w * 0.5, hh = h * 0.5, hd = d * 0.5;
    const faces = [
      [[0, 0, 1], [-hw, -hh, hd], [hw, -hh, hd], [hw, hh, hd], [-hw, hh, hd], w, h],
      [[0, 0, -1], [hw, -hh, -hd], [-hw, -hh, -hd], [-hw, hh, -hd], [hw, hh, -hd], w, h],
      [[1, 0, 0], [hw, -hh, hd], [hw, -hh, -hd], [hw, hh, -hd], [hw, hh, hd], d, h],
      [[-1, 0, 0], [-hw, -hh, -hd], [-hw, -hh, hd], [-hw, hh, hd], [-hw, hh, -hd], d, h],
      [[0, 1, 0], [-hw, hh, hd], [hw, hh, hd], [hw, hh, -hd], [-hw, hh, -hd], w, d],
      [[0, -1, 0], [-hw, -hh, -hd], [hw, -hh, -hd], [hw, -hh, hd], [-hw, -hh, hd], w, d],
    ];
    for (const [n, p0, p1, p2, p3, uw, vh] of faces) {
      const base = this.v.length / 11;
      const pts = [p0, p1, p2, p3];
      const uvs = [[0, 0], [uw * uvScale, 0], [uw * uvScale, vh * uvScale], [0, vh * uvScale]];
      for (let i = 0; i < 4; i++) {
        this.v.push(
          cx + pts[i][0], cy + pts[i][1], cz + pts[i][2],
          n[0], n[1], n[2],
          uvs[i][0], uvs[i][1],
          r, g, b
        );
      }
      this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    return this;
  }

  addCylinder(cx, cy, cz, rTop, rBot, h, segs = 12, r = 1, g = 1, b = 1, axis = 'y') {
    const base = this.v.length / 11;
    const hh = h * 0.5;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      if (axis === 'x') {
        this.v.push(cx - hh, cy + ca * rBot, cz + sa * rBot, 0, ca, sa, i / segs, 0, r, g, b);
        this.v.push(cx + hh, cy + ca * rTop, cz + sa * rTop, 0, ca, sa, i / segs, 1, r, g, b);
      } else {
        this.v.push(cx + ca * rBot, cy - hh, cz + sa * rBot, ca, 0, sa, i / segs, 0, r, g, b);
        this.v.push(cx + ca * rTop, cy + hh, cz + sa * rTop, ca, 0, sa, i / segs, 1, r, g, b);
      }
    }
    for (let i = 0; i < segs; i++) {
      const p = base + i * 2;
      this.idx.push(p, p + 1, p + 3, p, p + 3, p + 2);
    }
    // End caps
    const cBot = this.v.length / 11;
    if (axis === 'x') {
      this.v.push(cx - hh, cy, cz, -1, 0, 0, 0.5, 0.5, r, g, b);
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        this.v.push(cx - hh, cy + Math.cos(a) * rBot, cz + Math.sin(a) * rBot, -1, 0, 0, 0, 0, r, g, b);
      }
      for (let i = 1; i <= segs; i++) this.idx.push(cBot, cBot + i + 1, cBot + i);
      const cTop = this.v.length / 11;
      this.v.push(cx + hh, cy, cz, 1, 0, 0, 0.5, 0.5, r, g, b);
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        this.v.push(cx + hh, cy + Math.cos(a) * rTop, cz + Math.sin(a) * rTop, 1, 0, 0, 0, 0, r, g, b);
      }
      for (let i = 1; i <= segs; i++) this.idx.push(cTop, cTop + i, cTop + i + 1);
    } else {
      this.v.push(cx, cy - hh, cz, 0, -1, 0, 0.5, 0.5, r, g, b);
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        this.v.push(cx + Math.cos(a) * rBot, cy - hh, cz + Math.sin(a) * rBot, 0, -1, 0, 0, 0, r, g, b);
      }
      for (let i = 1; i <= segs; i++) this.idx.push(cBot, cBot + i, cBot + i + 1);
      const cTop = this.v.length / 11;
      this.v.push(cx, cy + hh, cz, 0, 1, 0, 0.5, 0.5, r, g, b);
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        this.v.push(cx + Math.cos(a) * rTop, cy + hh, cz + Math.sin(a) * rTop, 0, 1, 0, 0, 0, r, g, b);
      }
      for (let i = 1; i <= segs; i++) this.idx.push(cTop, cTop + i + 1, cTop + i);
    }
    return this;
  }

  addSphere(cx, cy, cz, rad, segs = 10, rings = 7, r = 1, g = 1, b = 1) {
    const base = this.v.length / 11;
    for (let j = 0; j <= rings; j++) {
      const phi = (j / rings) * Math.PI;
      const sp = Math.sin(phi), cp = Math.cos(phi);
      for (let i = 0; i <= segs; i++) {
        const th = (i / segs) * Math.PI * 2;
        const nx = sp * Math.cos(th), ny = cp, nz = sp * Math.sin(th);
        this.v.push(cx + nx * rad, cy + ny * rad, cz + nz * rad, nx, ny, nz, i / segs, j / rings, r, g, b);
      }
    }
    const stride = segs + 1;
    for (let j = 0; j < rings; j++) {
      for (let i = 0; i < segs; i++) {
        const a = base + j * stride + i;
        const b1 = a + stride;
        this.idx.push(a, b1, a + 1, b1, b1 + 1, a + 1);
      }
    }
    return this;
  }

  addQuad(p0, p1, p2, p3, nx, ny, nz, r = 1, g = 1, b = 1, uMax = 1, vMax = 1) {
    const base = this.v.length / 11;
    this.v.push(p0[0], p0[1], p0[2], nx, ny, nz, 0, 0, r, g, b);
    this.v.push(p1[0], p1[1], p1[2], nx, ny, nz, uMax, 0, r, g, b);
    this.v.push(p2[0], p2[1], p2[2], nx, ny, nz, uMax, vMax, r, g, b);
    this.v.push(p3[0], p3[1], p3[2], nx, ny, nz, 0, vMax, r, g, b);
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    return this;
  }

  build(gl) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.v), gl.STATIC_DRAW);

    const useUint32 = this.v.length / 11 > 65535;
    const ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(
      gl.ELEMENT_ARRAY_BUFFER,
      useUint32 ? new Uint32Array(this.idx) : new Uint16Array(this.idx),
      gl.STATIC_DRAW
    );

    const stride = 44;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, stride, 24);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 3, gl.FLOAT, false, stride, 32);
    gl.bindVertexArray(null);

    return {
      vao,
      vbo,
      ibo,
      count: this.idx.length,
      indexType: useUint32 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT,
    };
  }
}

export class Engine3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl2', {
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    if (!this.gl) throw new Error('WebGL2 unavailable');
    const gl = this.gl;
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    this.proj = new Float32Array(16);
    this.view = new Float32Array(16);
    this.vp = new Float32Array(16);
    this.tmpM = new Float32Array(16);
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
    this.quality = 'med';

    this.camPos = [0, 5, 10];
    this.camTarget = [0, 1, 0];
    this.fov = 60 * Math.PI / 180;

    this.env = {
      sunDir: [0.5, 0.8, 0.3],
      sunColor: [1.0, 0.96, 0.88],
      skyTop: [0.18, 0.45, 0.85],
      skyHor: [0.58, 0.78, 0.95],
      fogColor: [0.58, 0.78, 0.95],
      fogDensity: 0.0012,
      ambient: 0.45,
      nightFactor: 0.0,
      wetness: 0.0,
      headlightOn: false,
      hlPos: [0, 0, 0],
      hlDir: [0, 0, 1],
      time: 0,
    };

    this._initShaders();
    this._initTextures();
    this._initSkyAndParticles();
    this.resize();
  }

  setQuality(q) {
    this.quality = q;
    const dpr = window.devicePixelRatio || 1;
    this.pixelRatio = q === 'low' ? 0.75 : q === 'med' ? Math.min(dpr, 1.25) : Math.min(dpr, 2.0);
    this.resize();
  }

  resize() {
    const w = Math.max(1, Math.floor(window.innerWidth * this.pixelRatio));
    const h = Math.max(1, Math.floor(window.innerHeight * this.pixelRatio));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.gl.viewport(0, 0, w, h);
    this.aspect = w / h;
  }

  _compile(vsSrc, fsSrc) {
    const gl = this.gl;
    const compile = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(s));
      }
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(p));
    }
    return p;
  }

  _initShaders() {
    const litVS = `#version 300 es
    precision highp float;
    layout(location=0) in vec3 aPos;
    layout(location=1) in vec3 aNorm;
    layout(location=2) in vec2 aUv;
    layout(location=3) in vec3 aCol;
    layout(location=4) in vec4 iM0;
    layout(location=5) in vec4 iM1;
    layout(location=6) in vec4 iM2;
    layout(location=7) in vec4 iM3;
    layout(location=8) in vec3 iTint;

    uniform mat4 uVP;
    uniform mat4 uModel;
    uniform float uInstanced;
    uniform vec3 uTint;

    out vec3 vWorld;
    out vec3 vNorm;
    out vec2 vUv;
    out vec3 vCol;

    void main() {
      mat4 M = uInstanced > 0.5 ? mat4(iM0, iM1, iM2, iM3) : uModel;
      vec4 wp = M * vec4(aPos, 1.0);
      vWorld = wp.xyz;
      vNorm = normalize(mat3(M) * aNorm);
      vUv = aUv;
      vCol = aCol * (uInstanced > 0.5 ? iTint : uTint);
      gl_Position = uVP * wp;
    }`;

    const litFS = `#version 300 es
    precision mediump float;
    in vec3 vWorld;
    in vec3 vNorm;
    in vec2 vUv;
    in vec3 vCol;

    uniform sampler2D uTex;
    uniform float uUseTex;
    uniform float uEmissive;
    uniform vec3 uCamPos;
    uniform vec3 uSunDir;
    uniform vec3 uSunCol;
    uniform vec3 uSkyHor;
    uniform vec3 uFogCol;
    uniform float uFogDens;
    uniform float uAmbient;
    uniform float uWet;
    uniform float uHlOn;
    uniform vec3 uHlPos;
    uniform vec3 uHlDir;
    uniform float uAlpha;

    out vec4 fragColor;

    void main() {
      vec3 N = normalize(vNorm);
      vec3 base = vCol;
      if (uUseTex > 0.5) {
        base *= texture(uTex, vUv).rgb;
      }

      float ndl = max(dot(N, normalize(uSunDir)), 0.0);
      float hemi = N.y * 0.5 + 0.5;
      vec3 amb = mix(vec3(0.22, 0.24, 0.28), uSkyHor, hemi) * uAmbient;
      vec3 diff = uSunCol * ndl * 0.92;

      vec3 V = normalize(uCamPos - vWorld);
      vec3 H = normalize(normalize(uSunDir) + V);
      float specPow = mix(18.0, 48.0, uWet);
      float spec = pow(max(dot(N, H), 0.0), specPow) * mix(0.15, 0.65, uWet) * ndl;

      vec3 lit = base * (amb + diff) + uSunCol * spec + base * uEmissive;

      if (uHlOn > 0.5) {
        vec3 toFrag = vWorld - uHlPos;
        float dist = length(toFrag);
        if (dist < 75.0 && dist > 0.5) {
          vec3 dir = toFrag / dist;
          float cone = smoothstep(0.78, 0.96, dot(dir, normalize(uHlDir)));
          float att = clamp(1.0 - dist / 75.0, 0.0, 1.0);
          float fndl = max(dot(N, -dir), 0.2);
          lit += base * vec3(1.0, 0.95, 0.82) * cone * att * att * fndl * 1.65;
        }
      }

      float camDist = length(uCamPos - vWorld);
      float fog = 1.0 - exp(-pow(camDist * uFogDens, 1.65));
      vec3 col = mix(lit, uFogCol, clamp(fog, 0.0, 1.0));
      fragColor = vec4(col, uAlpha);
    }`;

    this.litProg = this._compile(litVS, litFS);
    const gl = this.gl;
    this.litLoc = {
      uVP: gl.getUniformLocation(this.litProg, 'uVP'),
      uModel: gl.getUniformLocation(this.litProg, 'uModel'),
      uInstanced: gl.getUniformLocation(this.litProg, 'uInstanced'),
      uTint: gl.getUniformLocation(this.litProg, 'uTint'),
      uTex: gl.getUniformLocation(this.litProg, 'uTex'),
      uUseTex: gl.getUniformLocation(this.litProg, 'uUseTex'),
      uEmissive: gl.getUniformLocation(this.litProg, 'uEmissive'),
      uCamPos: gl.getUniformLocation(this.litProg, 'uCamPos'),
      uSunDir: gl.getUniformLocation(this.litProg, 'uSunDir'),
      uSunCol: gl.getUniformLocation(this.litProg, 'uSunCol'),
      uSkyHor: gl.getUniformLocation(this.litProg, 'uSkyHor'),
      uFogCol: gl.getUniformLocation(this.litProg, 'uFogCol'),
      uFogDens: gl.getUniformLocation(this.litProg, 'uFogDens'),
      uAmbient: gl.getUniformLocation(this.litProg, 'uAmbient'),
      uWet: gl.getUniformLocation(this.litProg, 'uWet'),
      uHlOn: gl.getUniformLocation(this.litProg, 'uHlOn'),
      uHlPos: gl.getUniformLocation(this.litProg, 'uHlPos'),
      uHlDir: gl.getUniformLocation(this.litProg, 'uHlDir'),
      uAlpha: gl.getUniformLocation(this.litProg, 'uAlpha'),
    };

    // Animated Water Shader
    const waterVS = `#version 300 es
    precision highp float;
    layout(location=0) in vec3 aPos;
    uniform mat4 uVP;
    uniform float uTime;
    out vec3 vWorld;
    out float vWave;
    void main() {
      vec3 p = aPos;
      float w = sin(p.x * 0.09 + uTime * 2.1) * 0.35 + cos(p.z * 0.11 + uTime * 1.7) * 0.30;
      p.y += w;
      vWorld = p;
      vWave = w;
      gl_Position = uVP * vec4(p, 1.0);
    }`;
    const waterFS = `#version 300 es
    precision mediump float;
    in vec3 vWorld;
    in float vWave;
    uniform vec3 uCamPos;
    uniform vec3 uSunDir;
    uniform vec3 uSkyTop;
    uniform vec3 uFogCol;
    uniform float uFogDens;
    uniform float uTime;
    out vec4 fragColor;
    void main() {
      vec3 V = normalize(uCamPos - vWorld);
      vec3 N = normalize(vec3(sin(vWorld.x * 0.15 + uTime * 2.2) * 0.14, 1.0, cos(vWorld.z * 0.15 + uTime * 1.9) * 0.14));
      float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
      vec3 deep = vec3(0.03, 0.18, 0.34);
      vec3 shallow = vec3(0.06, 0.42, 0.56);
      vec3 col = mix(deep, shallow, clamp(vWave * 0.8 + 0.5, 0.0, 1.0));
      col = mix(col, uSkyTop * 1.1, fres * 0.65);
      vec3 H = normalize(normalize(uSunDir) + V);
      float spec = pow(max(dot(N, H), 0.0), 64.0) * 0.85;
      col += vec3(1.0, 0.96, 0.85) * spec;
      float camDist = length(uCamPos - vWorld);
      float fog = 1.0 - exp(-pow(camDist * uFogDens, 1.65));
      fragColor = vec4(mix(col, uFogCol, clamp(fog, 0.0, 1.0)), 0.88);
    }`;
    this.waterProg = this._compile(waterVS, waterFS);
    this.waterLoc = {
      uVP: gl.getUniformLocation(this.waterProg, 'uVP'),
      uTime: gl.getUniformLocation(this.waterProg, 'uTime'),
      uCamPos: gl.getUniformLocation(this.waterProg, 'uCamPos'),
      uSunDir: gl.getUniformLocation(this.waterProg, 'uSunDir'),
      uSkyTop: gl.getUniformLocation(this.waterProg, 'uSkyTop'),
      uFogCol: gl.getUniformLocation(this.waterProg, 'uFogCol'),
      uFogDens: gl.getUniformLocation(this.waterProg, 'uFogDens'),
    };

    // Sky Dome Shader
    const skyVS = `#version 300 es
    precision highp float;
    layout(location=0) in vec3 aPos;
    uniform mat4 uVP;
    uniform vec3 uCamPos;
    out vec3 vDir;
    void main() {
      vDir = normalize(aPos);
      vec4 p = uVP * vec4(aPos * 1600.0 + uCamPos, 1.0);
      gl_Position = p.xyww;
    }`;
    const skyFS = `#version 300 es
    precision mediump float;
    in vec3 vDir;
    uniform vec3 uSkyTop;
    uniform vec3 uSkyHor;
    uniform vec3 uSunDir;
    uniform vec3 uSunCol;
    uniform float uNight;
    out vec4 fragColor;
    void main() {
      vec3 d = normalize(vDir);
      float h = clamp(d.y, 0.0, 1.0);
      vec3 col = mix(uSkyHor, uSkyTop, pow(h, 0.55));
      float sunAmt = max(dot(d, normalize(uSunDir)), 0.0);
      col += uSunCol * pow(sunAmt, 24.0) * 0.45;
      if (sunAmt > 0.996) col = mix(col, vec3(1.0, 0.98, 0.85), 0.95);
      // Moon opposite sun
      float moonAmt = max(dot(d, normalize(-uSunDir)), 0.0);
      if (uNight > 0.2 && moonAmt > 0.997) col = mix(col, vec3(0.85, 0.92, 1.0), uNight);
      fragColor = vec4(col, 1.0);
    }`;
    this.skyProg = this._compile(skyVS, skyFS);
    this.skyLoc = {
      uVP: gl.getUniformLocation(this.skyProg, 'uVP'),
      uCamPos: gl.getUniformLocation(this.skyProg, 'uCamPos'),
      uSkyTop: gl.getUniformLocation(this.skyProg, 'uSkyTop'),
      uSkyHor: gl.getUniformLocation(this.skyProg, 'uSkyHor'),
      uSunDir: gl.getUniformLocation(this.skyProg, 'uSunDir'),
      uSunCol: gl.getUniformLocation(this.skyProg, 'uSunCol'),
      uNight: gl.getUniformLocation(this.skyProg, 'uNight'),
    };

    // Particles Shader
    const ptVS = `#version 300 es
    precision highp float;
    layout(location=0) in vec3 aPos;
    layout(location=1) in vec4 aCol;
    layout(location=2) in float aSize;
    uniform mat4 uVP;
    out vec4 vCol;
    void main() {
      vCol = aCol;
      gl_Position = uVP * vec4(aPos, 1.0);
      gl_PointSize = clamp(aSize / max(gl_Position.w, 1.0), 2.0, 48.0);
    }`;
    const ptFS = `#version 300 es
    precision mediump float;
    in vec4 vCol;
    out vec4 fragColor;
    void main() {
      vec2 c = gl_PointCoord - 0.5;
      float r = dot(c, c);
      if (r > 0.25) discard;
      fragColor = vec4(vCol.rgb, vCol.a * (1.0 - r * 3.8));
    }`;
    this.ptProg = this._compile(ptVS, ptFS);
    this.ptLoc = { uVP: gl.getUniformLocation(this.ptProg, 'uVP') };
  }

  _makeTex(size, drawFn) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    drawFn(ctx, size);
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return tex;
  }

  _initTextures() {
    this.texRoad = this._makeTex(128, (ctx, s) => {
      ctx.fillStyle = '#30343c';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 400; i++) {
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
        ctx.fillRect(Math.random() * s, Math.random() * s, 2, 2);
      }
      ctx.fillStyle = '#e6c229';
      ctx.fillRect(s * 0.48, 0, s * 0.04, s);
      ctx.fillStyle = '#cfd6e0';
      ctx.fillRect(2, 0, 3, s);
      ctx.fillRect(s - 5, 0, 3, s);
    });

    this.texBuilding = this._makeTex(128, (ctx, s) => {
      ctx.fillStyle = '#627084';
      ctx.fillRect(0, 0, s, s);
      for (let y = 6; y < s; y += 16) {
        for (let x = 6; x < s; x += 16) {
          ctx.fillStyle = Math.random() > 0.25 ? '#9fd3f5' : '#2a374a';
          ctx.fillRect(x, y, 10, 11);
        }
      }
    });

    this.texGrass = this._makeTex(128, (ctx, s) => {
      ctx.fillStyle = '#4a7c3a';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 500; i++) {
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(110,165,65,0.22)' : 'rgba(35,65,25,0.22)';
        ctx.fillRect(Math.random() * s, Math.random() * s, 3, 3);
      }
    });

    this.texRunway = this._makeTex(128, (ctx, s) => {
      ctx.fillStyle = '#282c34';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(s * 0.46, 12, s * 0.08, s * 0.5);
      ctx.fillRect(4, 0, 4, s);
      ctx.fillRect(s - 8, 0, 4, s);
    });
  }

  _initSkyAndParticles() {
    const gl = this.gl;
    // Sky sphere
    const sg = new GeoBuilder().addSphere(0, 0, 0, 1, 16, 10, 1, 1, 1);
    // Reverse winding for inside view
    for (let i = 0; i < sg.idx.length; i += 3) {
      const t = sg.idx[i + 1]; sg.idx[i + 1] = sg.idx[i + 2]; sg.idx[i + 2] = t;
    }
    this.skyGeo = sg.build(gl);

    // Water grid
    const wg = new GeoBuilder();
    const grid = 48, span = 2800, half = span * 0.5, step = span / grid;
    for (let z = 0; z <= grid; z++) {
      for (let x = 0; x <= grid; x++) {
        wg.v.push(-half + x * step, 0, -half + z * step, 0, 1, 0, x / grid, z / grid, 1, 1, 1);
      }
    }
    for (let z = 0; z < grid; z++) {
      for (let x = 0; x < grid; x++) {
        const a = z * (grid + 1) + x, b = a + grid + 1;
        wg.idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    this.waterGeo = wg.build(gl);

    // Dynamic particles buffer (max 1500 particles, 8 floats each: pos3, col4, size1)
    this.maxParticles = 1500;
    this.particles = [];
    this.ptData = new Float32Array(this.maxParticles * 8);
    this.ptVao = gl.createVertexArray();
    gl.bindVertexArray(this.ptVao);
    this.ptVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ptVbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.ptData.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 32, 28);
    gl.bindVertexArray(null);
  }

  spawnParticle(x, y, z, vx, vy, vz, r, g, b, a, size, life) {
    if (this.particles.length >= this.maxParticles) return;
    this.particles.push({ x, y, z, vx, vy, vz, r, g, b, a, size, life, maxLife: life });
  }

  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
    }
  }

  createInstancedBatch(geo, matrices, tints, tex = null) {
    const gl = this.gl;
    const count = matrices.length / 16;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, geo.vbo);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, geo.ibo);
    const stride = 44;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, stride, 24);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 3, gl.FLOAT, false, stride, 32);

    const mbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, mbo);
    gl.bufferData(gl.ARRAY_BUFFER, matrices, gl.STATIC_DRAW);
    for (let c = 0; c < 4; c++) {
      gl.enableVertexAttribArray(4 + c);
      gl.vertexAttribPointer(4 + c, 4, gl.FLOAT, false, 64, c * 16);
      gl.vertexAttribDivisor(4 + c, 1);
    }

    const tbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, tbo);
    gl.bufferData(gl.ARRAY_BUFFER, tints, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(8);
    gl.vertexAttribPointer(8, 3, gl.FLOAT, false, 12, 0);
    gl.vertexAttribDivisor(8, 1);
    gl.bindVertexArray(null);

    return { vao, geo, count, tex };
  }

  beginFrame() {
    const gl = this.gl;
    mat4Perspective(this.proj, this.fov, this.aspect, 0.35, 2200);
    mat4LookAt(
      this.view,
      this.camPos[0], this.camPos[1], this.camPos[2],
      this.camTarget[0], this.camTarget[1], this.camTarget[2]
    );
    mat4Mul(this.vp, this.proj, this.view);

    gl.clearColor(this.env.fogColor[0], this.env.fogColor[1], this.env.fogColor[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Draw Sky Dome
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(false);
    gl.useProgram(this.skyProg);
    gl.uniformMatrix4fv(this.skyLoc.uVP, false, this.vp);
    gl.uniform3fv(this.skyLoc.uCamPos, this.camPos);
    gl.uniform3fv(this.skyLoc.uSkyTop, this.env.skyTop);
    gl.uniform3fv(this.skyLoc.uSkyHor, this.env.skyHor);
    gl.uniform3fv(this.skyLoc.uSunDir, this.env.sunDir);
    gl.uniform3fv(this.skyLoc.uSunCol, this.env.sunColor);
    gl.uniform1f(this.skyLoc.uNight, this.env.nightFactor);
    gl.bindVertexArray(this.skyGeo.vao);
    gl.drawElements(gl.TRIANGLES, this.skyGeo.count, this.skyGeo.indexType, 0);
    gl.depthMask(true);
    gl.depthFunc(gl.LESS);

    // Bind main lit shader uniforms
    gl.useProgram(this.litProg);
    gl.uniformMatrix4fv(this.litLoc.uVP, false, this.vp);
    gl.uniform3fv(this.litLoc.uCamPos, this.camPos);
    gl.uniform3fv(this.litLoc.uSunDir, this.env.sunDir);
    gl.uniform3fv(this.litLoc.uSunCol, this.env.sunColor);
    gl.uniform3fv(this.litLoc.uSkyHor, this.env.skyHor);
    gl.uniform3fv(this.litLoc.uFogCol, this.env.fogColor);
    gl.uniform1f(this.litLoc.uFogDens, this.env.fogDensity);
    gl.uniform1f(this.litLoc.uAmbient, this.env.ambient);
    gl.uniform1f(this.litLoc.uWet, this.env.wetness);
    gl.uniform1f(this.litLoc.uHlOn, this.env.headlightOn ? 1 : 0);
    gl.uniform3fv(this.litLoc.uHlPos, this.env.hlPos);
    gl.uniform3fv(this.litLoc.uHlDir, this.env.hlDir);
  }

  drawMesh(geo, modelMat, tint = [1, 1, 1], tex = null, emissive = 0, alpha = 1) {
    const gl = this.gl;
    gl.uniform1f(this.litLoc.uInstanced, 0);
    gl.uniformMatrix4fv(this.litLoc.uModel, false, modelMat);
    gl.uniform3fv(this.litLoc.uTint, tint);
    gl.uniform1f(this.litLoc.uEmissive, emissive);
    gl.uniform1f(this.litLoc.uAlpha, alpha);
    if (tex) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(this.litLoc.uTex, 0);
      gl.uniform1f(this.litLoc.uUseTex, 1);
    } else {
      gl.uniform1f(this.litLoc.uUseTex, 0);
    }
    gl.bindVertexArray(geo.vao);
    gl.drawElements(gl.TRIANGLES, geo.count, geo.indexType, 0);
  }

  drawInstanced(batch, emissive = 0) {
    const gl = this.gl;
    if (!batch || batch.count === 0) return;
    gl.uniform1f(this.litLoc.uInstanced, 1);
    gl.uniform1f(this.litLoc.uEmissive, emissive);
    gl.uniform1f(this.litLoc.uAlpha, 1);
    if (batch.tex) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, batch.tex);
      gl.uniform1i(this.litLoc.uTex, 0);
      gl.uniform1f(this.litLoc.uUseTex, 1);
    } else {
      gl.uniform1f(this.litLoc.uUseTex, 0);
    }
    gl.bindVertexArray(batch.vao);
    gl.drawElementsInstanced(gl.TRIANGLES, batch.geo.count, batch.geo.indexType, 0, batch.count);
  }

  drawWater() {
    const gl = this.gl;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.waterProg);
    gl.uniformMatrix4fv(this.waterLoc.uVP, false, this.vp);
    gl.uniform1f(this.waterLoc.uTime, this.env.time);
    gl.uniform3fv(this.waterLoc.uCamPos, this.camPos);
    gl.uniform3fv(this.waterLoc.uSunDir, this.env.sunDir);
    gl.uniform3fv(this.waterLoc.uSkyTop, this.env.skyTop);
    gl.uniform3fv(this.waterLoc.uFogCol, this.env.fogColor);
    gl.uniform1f(this.waterLoc.uFogDens, this.env.fogDensity);
    gl.bindVertexArray(this.waterGeo.vao);
    gl.drawElements(gl.TRIANGLES, this.waterGeo.count, this.waterGeo.indexType, 0);
    gl.disable(gl.BLEND);
    gl.useProgram(this.litProg);
  }

  drawParticles() {
    const gl = this.gl;
    if (this.particles.length === 0) return;
    const n = this.particles.length;
    for (let i = 0; i < n; i++) {
      const p = this.particles[i];
      const o = i * 8;
      const fade = p.life / p.maxLife;
      this.ptData[o] = p.x;
      this.ptData[o + 1] = p.y;
      this.ptData[o + 2] = p.z;
      this.ptData[o + 3] = p.r;
      this.ptData[o + 4] = p.g;
      this.ptData[o + 5] = p.b;
      this.ptData[o + 6] = p.a * fade;
      this.ptData[o + 7] = p.size;
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.useProgram(this.ptProg);
    gl.uniformMatrix4fv(this.ptLoc.uVP, false, this.vp);
    gl.bindVertexArray(this.ptVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ptVbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.ptData.subarray(0, n * 8));
    gl.drawArrays(gl.POINTS, 0, n);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.useProgram(this.litProg);
  }
}
