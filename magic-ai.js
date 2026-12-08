// ✦ Camom Magic · IA de ampliação (Real-ESRGAN "realesr-general-x4v3", código aberto, BSD-3).
// Roda no próprio aparelho, na placa de vídeo (WebGPU), sem internet. Amplia 4× e redesenha bordas e traços finos.
(function () {
  'use strict';
  const SCALE = 4, HALO = 36, TILE = 192; // pedaços com margem (a rede "enxerga" ~34 px em volta)
  let ready = null;

  const SHADER = /* wgsl */`
struct P { w: u32, h: u32, ci4: u32, co4: u32, wOff: u32, bOff: u32, aOff: u32, pad: u32 };
@group(0) @binding(0) var<uniform> p: P;
@group(0) @binding(1) var<storage, read> W: array<vec4<f32>>;   // pesos (cada mat4 = 4 vec4)
@group(0) @binding(2) var<storage, read> X: array<vec4<f32>>;   // entrada [ci4][h][w]
@group(0) @binding(3) var<storage, read_write> Y: array<vec4<f32>>; // saída [co4][h][w]
@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) g: vec3<u32>) {
  let x = i32(g.x); let y = i32(g.y); let w = i32(p.w); let h = i32(p.h);
  if (x >= w || y >= h) { return; }
  let hw = u32(w * h);
  for (var oc: u32 = 0u; oc < p.co4; oc = oc + 1u) {
    var acc = W[p.bOff + oc];
    for (var t: i32 = 0; t < 9; t = t + 1) {
      let xx = x + (t % 3) - 1; let yy = y + (t / 3) - 1;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) { continue; }
      let pix = u32(yy * w + xx);
      for (var ic: u32 = 0u; ic < p.ci4; ic = ic + 1u) {
        let v = X[ic * hw + pix];
        let m = p.wOff + ((oc * p.ci4 + ic) * 9u + u32(t)) * 4u;
        acc = acc + W[m] * v.x + W[m + 1u] * v.y + W[m + 2u] * v.z + W[m + 3u] * v.w;
      }
    }
    let a = W[p.aOff + oc];
    Y[oc * hw + u32(y * w + x)] = select(acc * a, acc, acc >= vec4<f32>(0.0));
  }
}`;

  // modelos: 'logo' = Real-ESRGAN animevideo-v3 (treinado com desenho chapado: traço nítido, cor lisa) · 'geral' = general-x4v3 (fotos)
  const MODELS = { logo: { file: 'vendor/esrgan-logo-x4.bin', body: 16 }, geral: { file: 'vendor/esrgan-x4.bin', body: 32 } };
  let readyFor = '';
  async function init(model = 'geral') {
    if (ready && readyFor === model) return ready;
    readyFor = model;
    ready = (async () => {
      if (!navigator.gpu) throw new Error('sem WebGPU');
      const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
      if (!adapter) throw new Error('sem placa de vídeo compatível');
      const device = await adapter.requestDevice({ requiredLimits: { maxStorageBufferBindingSize: Math.min(adapter.limits.maxStorageBufferBindingSize, 256 * 1024 * 1024), maxBufferSize: Math.min(adapter.limits.maxBufferSize, 256 * 1024 * 1024) } });
      const M = MODELS[model] || MODELS.geral, buf = await (await fetch(M.file)).arrayBuffer();
      const f = new Float32Array(buf);
      // camadas: 3→64 (+PReLU), 32× 64→64 (+PReLU), 64→48
      const layers = [[1, 16]]; for (let i = 0; i < M.body; i++) layers.push([16, 16]); layers.push([16, 12]);
      let off = 0; const meta = layers.map(([ci4, co4]) => { const m = { ci4, co4, wOff: off / 4 }; off += co4 * ci4 * 9 * 16; m.bOff = off / 4; off += co4 * 4; m.aOff = off / 4; off += co4 * 4; return m; });
      if (off !== f.length) throw new Error('pesos da IA inválidos');
      const wBuf = device.createBuffer({ size: f.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }); device.queue.writeBuffer(wBuf, 0, f);
      const module = device.createShaderModule({ code: SHADER });
      const pipe = device.createComputePipeline({ layout: 'auto', compute: { module, entryPoint: 'main' } });
      return { device, wBuf, pipe, meta };
    })();
    ready.catch(() => { ready = null; });
    return ready;
  }

  // roda a rede num pedaço (RGB 0..1, w×h) e devolve os 48 canais da última camada
  async function runTile(ctx, rgb, w, h) {
    const { device, wBuf, pipe, meta } = ctx, hw = w * h;
    const size = 16 * hw * 16; // 16 grupos de 4 canais × 4 bytes × 4
    const A = device.createBuffer({ size, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC });
    const B = device.createBuffer({ size, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
    const inp = new Float32Array(hw * 4); for (let i = 0; i < hw; i++) { inp[i * 4] = rgb[i * 3]; inp[i * 4 + 1] = rgb[i * 3 + 1]; inp[i * 4 + 2] = rgb[i * 3 + 2]; }
    device.queue.writeBuffer(A, 0, inp);
    const unis = [], enc = device.createCommandEncoder();
    let src = A, dst = B;
    for (const m of meta) {
      const u = device.createBuffer({ size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
      device.queue.writeBuffer(u, 0, new Uint32Array([w, h, m.ci4, m.co4, m.wOff, m.bOff, m.aOff, 0])); unis.push(u);
      const bg = device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: u } }, { binding: 1, resource: { buffer: wBuf } }, { binding: 2, resource: { buffer: src } }, { binding: 3, resource: { buffer: dst } }] });
      const pass = enc.beginComputePass(); pass.setPipeline(pipe); pass.setBindGroup(0, bg); pass.dispatchWorkgroups(Math.ceil(w / 8), Math.ceil(h / 8)); pass.end();
      const t = src; src = dst; dst = t;
    }
    const outBytes = 12 * hw * 16, read = device.createBuffer({ size: outBytes, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    enc.copyBufferToBuffer(src, 0, read, 0, outBytes);
    device.queue.submit([enc.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const out = new Float32Array(read.getMappedRange().slice(0)); read.unmap();
    [A, B, read, ...unis].forEach(b => b.destroy());
    return out; // [12][h][w][4] = 48 canais
  }

  // imagem (canvas ou img) → canvas 4× maior
  async function upscale(img, onProgress, model) {
    const ctx = await init(model || 'geral');
    const W0 = img.width, H0 = img.height;
    const c = document.createElement('canvas'); c.width = W0; c.height = H0; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const src = g.getImageData(0, 0, W0, H0).data;
    const out = document.createElement('canvas'); out.width = W0 * SCALE; out.height = H0 * SCALE;
    const og = out.getContext('2d');
    const tiles = []; for (let ty = 0; ty < H0; ty += TILE) for (let tx = 0; tx < W0; tx += TILE) tiles.push([tx, ty]);
    let done = 0;
    for (const [tx, ty] of tiles) {
      const x0 = Math.max(0, tx - HALO), y0 = Math.max(0, ty - HALO), x1 = Math.min(W0, tx + TILE + HALO), y1 = Math.min(H0, ty + TILE + HALO);
      const w = x1 - x0, h = y1 - y0, rgb = new Float32Array(w * h * 3), alpha = new Float32Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((y0 + y) * W0 + x0 + x) * 4, j = y * w + x; rgb[j * 3] = src[i] / 255; rgb[j * 3 + 1] = src[i + 1] / 255; rgb[j * 3 + 2] = src[i + 2] / 255; alpha[j] = src[i + 3]; }
      const feat = await runTile(ctx, rgb, w, h), hw = w * h;
      // só o miolo do pedaço (sem a margem): pixel shuffle 4× + imagem ampliada simples por baixo
      const vx0 = tx - x0, vy0 = ty - y0, vw = Math.min(TILE, W0 - tx), vh = Math.min(TILE, H0 - ty);
      const im = og.createImageData(vw * SCALE, vh * SCALE), d = im.data, OW = vw * SCALE;
      for (let y = 0; y < vh; y++) for (let x = 0; x < vw; x++) {
        const pix = (vy0 + y) * w + (vx0 + x);
        for (let c3 = 0; c3 < 3; c3++) {
          const base = rgb[pix * 3 + c3];
          for (let ry = 0; ry < SCALE; ry++) for (let rx = 0; rx < SCALE; rx++) {
            const ch = c3 * 16 + ry * 4 + rx, v = feat[((ch >> 2) * hw + pix) * 4 + (ch & 3)] + base;
            const o = ((y * SCALE + ry) * OW + x * SCALE + rx) * 4; d[o + c3] = v * 255; if (c3 === 0) d[o + 3] = alpha[pix];
          }
        }
      }
      og.putImageData(im, tx * SCALE, ty * SCALE);
      done++; if (onProgress) onProgress(done / tiles.length);
    }
    return out;
  }

  window.CamomAI = { upscale, available: async () => { try { await init(); return true; } catch (_) { return false; } } };
})();
