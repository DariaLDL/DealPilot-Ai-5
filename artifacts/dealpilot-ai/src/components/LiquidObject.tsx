import { useEffect, useRef, useState } from "react";

/** Small local WebGL sculpture. No network assets, WebGL framework or continuous layout work. */
export default function LiquidObject({
  compact = false,
}: {
  compact?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const node = canvas.current;
    if (!node) return;
    const gl = node.getContext("webgl", {
      alpha: true,
      antialias: true,
      powerPreference: "low-power",
      preserveDrawingBuffer: false,
    });
    if (!gl) return;
    const shader = (type: number, source: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, source);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        gl.deleteShader(s);
        return null;
      }
      return s;
    };
    const vs = shader(
      gl.VERTEX_SHADER,
      `attribute vec3 p; attribute vec3 n; uniform float t; uniform float aspect; varying vec3 normal; varying vec3 pos;
      void main(){ float a=t*.13+.4;float b=.65+sin(t*.19)*.12;
      mat3 ry=mat3(cos(a),0.,sin(a),0.,1.,0.,-sin(a),0.,cos(a));
      mat3 rx=mat3(1.,0.,0.,0.,cos(b),-sin(b),0.,sin(b),cos(b));
      vec3 v=rx*ry*p;normal=rx*ry*n;pos=v;float depth=3.5-v.z;
      gl_Position=vec4(v.x*2.7/aspect,v.y*2.7,v.z*.15,depth); }`,
    );
    const fs = shader(
      gl.FRAGMENT_SHADER,
      `precision mediump float; varying vec3 normal; varying vec3 pos;
      void main(){vec3 N=normalize(normal);vec3 V=normalize(vec3(0.,0.,4.)-pos);
      float f=pow(1.-abs(dot(N,V)),2.4);float light=max(dot(N,normalize(vec3(-.6,.9,1.))),0.);
      float spec=pow(max(dot(reflect(-normalize(vec3(-.4,.8,1.)),N),V),0.),42.);
      float rim=pow(max(dot(N,normalize(vec3(.8,-.4,.4))),0.),14.);
      float stripe=pow(abs(sin(N.y*4.+N.x*1.6)),20.)*.25;
      vec3 c=vec3(.025,.075,.18)+vec3(.055,.20,.43)*light+vec3(.15,.43,.85)*f;
      c+=vec3(.60,.80,1.)*spec*.95+vec3(.12,.38,.9)*rim+vec3(.12,.27,.46)*stripe;
      gl_FragColor=vec4(c,.95); }`,
    );
    if (!vs || !fs) return;
    const program = gl.createProgram()!;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return;
    }
    gl.useProgram(program);
    const vertices: number[] = [];
    const point = (u: number, v: number) => {
      const radius = 0.72 + 0.075 * Math.cos(3 * u),
        tube = 0.28;
      vertices.push(
        (radius + tube * Math.cos(v)) * Math.cos(u),
        (radius + tube * Math.cos(v)) * Math.sin(u),
        tube * Math.sin(v) + 0.11 * Math.sin(2 * u),
        Math.cos(v) * Math.cos(u),
        Math.cos(v) * Math.sin(u),
        Math.sin(v),
      );
    };
    const U = 72,
      W = 28;
    for (let i = 0; i < U; i++)
      for (let j = 0; j < W; j++) {
        const u = (i / U) * Math.PI * 2,
          u1 = ((i + 1) / U) * Math.PI * 2,
          v = (j / W) * Math.PI * 2,
          v1 = ((j + 1) / W) * Math.PI * 2;
        point(u, v);
        point(u1, v);
        point(u, v1);
        point(u, v1);
        point(u1, v);
        point(u1, v1);
      }
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
    for (const [name, offset] of [
      ["p", 0],
      ["n", 12],
    ] as const) {
      const a = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, 3, gl.FLOAT, false, 24, offset);
    }
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0, 0, 0, 0);
    const time = gl.getUniformLocation(program, "t"),
      aspect = gl.getUniformLocation(program, "aspect");
    let frame = 0,
      last = -Infinity,
      disposed = false,
      lost = false;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = true;
    function draw(ms: number) {
      if (disposed || lost) return;
      if (ms - last >= 1000 / 30 || reduced.matches) {
        last = ms;
        const rect = node!.getBoundingClientRect(),
          dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        const w = Math.round(rect.width * dpr),
          h = Math.round(rect.height * dpr);
        if (node!.width !== w || node!.height !== h) {
          node!.width = w;
          node!.height = h;
          gl!.viewport(0, 0, w, h);
        }
        gl!.clear(gl!.COLOR_BUFFER_BIT | gl!.DEPTH_BUFFER_BIT);
        gl!.uniform1f(time, reduced.matches ? 0 : ms / 1000);
        gl!.uniform1f(aspect, w / Math.max(h, 1));
        gl!.drawArrays(gl!.TRIANGLES, 0, vertices.length / 6);
      }
      if (!reduced.matches && visible && !document.hidden)
        frame = requestAnimationFrame(draw);
    }
    const restart = () => {
      cancelAnimationFrame(frame);
      if (!document.hidden && visible) frame = requestAnimationFrame(draw);
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      restart();
    });
    observer.observe(node);
    const contextLost = (event: Event) => {
      event.preventDefault();
      lost = true;
      cancelAnimationFrame(frame);
      setReady(false);
    };
    node.addEventListener("webglcontextlost", contextLost);
    document.addEventListener("visibilitychange", restart);
    reduced.addEventListener("change", restart);
    window.addEventListener("resize", restart);
    setReady(true);
    restart();
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      node.removeEventListener("webglcontextlost", contextLost);
      document.removeEventListener("visibilitychange", restart);
      reduced.removeEventListener("change", restart);
      window.removeEventListener("resize", restart);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, []);
  return (
    <div
      className={`liquid-object ${compact ? "compact" : ""}`}
      aria-hidden="true"
    >
      <div className="object-halo" />
      <canvas ref={canvas} style={{ opacity: ready ? 1 : 0 }} />
      {!ready && <div className="object-fallback" />}
      <div className="object-orbit" />
    </div>
  );
}
