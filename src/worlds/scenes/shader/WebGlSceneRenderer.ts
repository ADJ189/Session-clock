// Lazy WebGL2 / GLSL atmospheric shader renderer with automatic Canvas2D fallback.
// Zero Three.js dependency: single fullscreen-quad VAO, shared uniforms,
// context-loss recovery, and strict engine pixel-area caps.

import { computeSafeCanvasScale, getEngineProfile } from "../../../platform/profiles";

export type ShaderSceneId =
  | "aurora-silk"
  | "monsoon-rain-glass"
  | "event-horizon"
  | "deep-nebula"
  | "solar-dune";

const VERT_SRC = `#version 300 es
in vec2 a_pos;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const FRAG_HEADER = `#version 300 es
precision mediump float;
out vec4 fragColor;
uniform vec2 u_resolution;
uniform float u_time;
uniform float u_audioEnergy;
uniform vec3 u_colorA;
uniform vec3 u_colorB;
uniform vec3 u_colorC;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p *= 2.02;
    a *= 0.5;
  }
  return v;
}`;

const FRAG_BODIES: Record<ShaderSceneId, string> = {
  "aurora-silk": `${FRAG_HEADER}
void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution.xy;
  float wave = fbm(vec2(uv.x * 3.0 + u_time * 0.08, uv.y * 1.8 - u_time * 0.05));
  float ribbon = smoothstep(0.25, 0.85, wave + (1.0 - abs(uv.y - 0.55) * 1.6)) * (0.85 + u_audioEnergy * 0.3);
  vec3 col = mix(u_colorA, u_colorB, uv.y);
  col = mix(col, u_colorC, ribbon * 0.55);
  fragColor = vec4(col, 1.0);
}`,
  "monsoon-rain-glass": `${FRAG_HEADER}
void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution.xy;
  float streaks = fbm(vec2(uv.x * 18.0, uv.y * 4.0 + u_time * 0.45));
  float glow = fbm(uv * 2.5 - u_time * 0.03);
  vec3 col = mix(u_colorA, u_colorB, glow);
  col += u_colorC * smoothstep(0.62, 0.92, streaks) * (0.22 + u_audioEnergy * 0.15);
  fragColor = vec4(col, 1.0);
}`,
  "event-horizon": `${FRAG_HEADER}
void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * u_resolution.xy) / min(u_resolution.x, u_resolution.y);
  float r = length(p);
  float ang = atan(p.y, p.x) + u_time * 0.12 / max(r, 0.15);
  float ring = exp(-pow((r - 0.32) * 8.0, 2.0)) * (0.7 + 0.3 * sin(ang * 3.0));
  vec3 col = u_colorA * smoothstep(0.16, 0.28, r);
  col += mix(u_colorB, u_colorC, 0.5 + 0.5 * sin(ang)) * ring * (1.0 + u_audioEnergy * 0.35);
  fragColor = vec4(col, 1.0);
}`,
  "deep-nebula": `${FRAG_HEADER}
void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution.xy;
  float n1 = fbm(uv * 3.2 + vec2(u_time * 0.03, -u_time * 0.02));
  float n2 = fbm(uv * 5.0 - vec2(u_time * 0.02, u_time * 0.04));
  vec3 col = mix(u_colorA, u_colorB, n1);
  col = mix(col, u_colorC, n2 * 0.45 * (0.9 + u_audioEnergy * 0.25));
  fragColor = vec4(col, 1.0);
}`,
  "solar-dune": `${FRAG_HEADER}
void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution.xy;
  float horizon = 0.35 + 0.04 * sin(uv.x * 5.0 + u_time * 0.08);
  float haze = smoothstep(horizon - 0.12, horizon + 0.28, uv.y);
  vec3 col = mix(u_colorA, u_colorB, haze);
  col += u_colorC * exp(-pow((uv.y - horizon) * 6.0, 2.0)) * (0.35 + u_audioEnergy * 0.2);
  fragColor = vec4(col, 1.0);
}`,
};

function parseHexVec3(hex: string): [number, number, number] {
  const c = hex.replace("#", "");
  if (c.length !== 6) return [0.05, 0.03, 0.1];
  return [
    Number.parseInt(c.slice(0, 2), 16) / 255,
    Number.parseInt(c.slice(2, 4), 16) / 255,
    Number.parseInt(c.slice(4, 6), 16) / 255,
  ];
}

export class WebGlSceneRenderer {
  private canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private uniforms: {
    res: WebGLUniformLocation | null;
    time: WebGLUniformLocation | null;
    energy: WebGLUniformLocation | null;
    a: WebGLUniformLocation | null;
    b: WebGLUniformLocation | null;
    c: WebGLUniformLocation | null;
  } | null = null;
  private colors: [[number, number, number], [number, number, number], [number, number, number]] = [
    [0.02, 0.01, 0.06],
    [0.12, 0.08, 0.32],
    [0.48, 0.96, 0.76],
  ];
  private onContextLostCb?: () => void;

  constructor(canvas: HTMLCanvasElement, onContextLost?: () => void) {
    this.canvas = canvas;
    this.onContextLostCb = onContextLost;
  }

  mount(sceneId: ShaderSceneId, palette: [string, string, string]): boolean {
    const gl = this.canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      powerPreference: "low-power",
    });
    if (!gl) return false;
    this.gl = gl;
    this.colors = [parseHexVec3(palette[0]), parseHexVec3(palette[1]), parseHexVec3(palette[2])];

    this.canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.onContextLostCb?.();
    });

    const vs = this.compile(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = this.compile(gl, gl.FRAGMENT_SHADER, FRAG_BODIES[sceneId]);
    if (!vs || !fs) return false;

    const program = gl.createProgram();
    if (!program) return false;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return false;
    }
    this.program = program;

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );
    const loc = gl.getAttribLocation(program, "a_pos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    this.uniforms = {
      res: gl.getUniformLocation(program, "u_resolution"),
      time: gl.getUniformLocation(program, "u_time"),
      energy: gl.getUniformLocation(program, "u_audioEnergy"),
      a: gl.getUniformLocation(program, "u_colorA"),
      b: gl.getUniformLocation(program, "u_colorB"),
      c: gl.getUniformLocation(program, "u_colorC"),
    };

    this.resize(this.canvas.clientWidth || window.innerWidth, this.canvas.clientHeight || window.innerHeight);
    return true;
  }

  private compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  resize(cssWidth: number, cssHeight: number): void {
    if (!this.gl) return;
    const scale = computeSafeCanvasScale(cssWidth, cssHeight, window.devicePixelRatio || 1, getEngineProfile());
    const w = Math.max(1, Math.floor(cssWidth * scale));
    const h = Math.max(1, Math.floor(cssHeight * scale));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.gl.viewport(0, 0, w, h);
  }

  frame(timeSec: number, audioEnergy = 0): void {
    const gl = this.gl;
    if (!gl || !this.program || !this.uniforms) return;
    gl.useProgram(this.program);
    gl.uniform2f(this.uniforms.res, this.canvas.width, this.canvas.height);
    gl.uniform1f(this.uniforms.time, timeSec);
    gl.uniform1f(this.uniforms.energy, Math.max(0, Math.min(1, audioEnergy)));
    gl.uniform3f(this.uniforms.a, ...this.colors[0]);
    gl.uniform3f(this.uniforms.b, ...this.colors[1]);
    gl.uniform3f(this.uniforms.c, ...this.colors[2]);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  dispose(): void {
    if (this.gl && this.program) {
      this.gl.deleteProgram(this.program);
    }
    this.program = null;
    this.gl = null;
    this.uniforms = null;
  }
}
