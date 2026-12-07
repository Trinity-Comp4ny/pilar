/* Raio-X em 3D: os pavimentos empilhados na cota, parede levantada no pé-direito, estrutura, tubos e eletrodutos
   na altura (do IFC quando o modelo diz; por convenção quando é DWG, e a tela avisa), e o "posso furar aqui?"
   tocando na parede, que mede a distância em 3D até cada tubo, eletroduto, pilar e viga.
   Depende de window.RX (raiox.html) e de THREE + OrbitControls (carregados sob demanda). */
(function () {
  const PD = 2.8;
  const ANDAR = /^(fundação|inferior|térreo|mezanino|superior|\d+º pavimento|pavimento tipo|cobertura|ático)$/;
  const NIVEL = { 'fundação': -1.2, inferior: -3, 'térreo': 0, mezanino: 1.6, superior: 3, 'pavimento tipo': 6, cobertura: null, 'ático': null };
  // altura de cada sistema acima do piso quando o desenho não diz (DWG): convenção de obra residencial
  const ALT = { 'eletroduto teto': PD - 0.05, 'eletroduto piso': 0.02, 'eletroduto': PD - 0.05, 'fiação': PD - 0.05,
    'água fria': PD - 0.3, 'água quente': PD - 0.35, 'esgoto': -0.15, 'pluvial': -0.2, 'gás': 1.0, 'ventilação': PD - 0.4, 'hidráulica': 0.4 };
  const ALT_EQ = { quadro: 1.5, tomada: 0.3, interruptor: 1.1, 'luminária': PD - 0.05, ralo: 0, registro: 1.1, 'louça': 0.8, 'subida/descida': 1.4 };
  let R, cena, cam, ctl, ren, raiz, el, lab, paredes = [], dados = [], marca = null, modo = 'maquete', todos = false, separa = false, ativo = false, pronto = false;
  const g = () => window.RX.st();

  function nivelDe(p, lista) {
    if (p.ifc && p.cota != null) return p.cota;
    if (NIVEL[p.nome] != null) return NIVEL[p.nome];
    const m = /^(\d+)º pavimento$/.exec(p.nome); if (m) return (+m[1] - 1) * 3;
    const alt = lista.filter(q => !/cobertura|ático/.test(q.nome)).map(q => nivelDe(q, [])).filter(v => v != null && isFinite(v));
    const topo = alt.length ? Math.max(...alt) + 3 : 3;
    return p.nome === 'ático' ? topo + 2.5 : topo;
  }
  // centro e extensão do desenho do pavimento (percentil 5 a 95: ignora carimbo e peça perdida longe)
  function caixa(p) {
    const xs = [], ys = [];
    const ad = (x, y) => { xs.push(x); ys.push(y); };
    p.base.forEach(s => { ad(s[0], s[1]); ad(s[2], s[3]); });
    if (xs.length < 20) p.rotas.forEach(r => r.p.forEach(q => ad(q[0], q[1])));
    if (xs.length < 20) p.equip.forEach(q => ad(q.x, q.y));
    if (!xs.length) return null;
    xs.sort((a, b) => a - b); ys.sort((a, b) => a - b);
    const q = (a, f) => a[Math.min(a.length - 1, Math.floor(a.length * f))];
    return { x0: q(xs, .05), x1: q(xs, .95), y0: q(ys, .05), y1: q(ys, .95), cx: q(xs, .5), cy: q(ys, .5) };
  }
  function pilha() {
    const { O, P } = g();
    if (!todos || !P) return P ? [P] : [];
    let L = P.ifc ? O.pavs.filter(p => p.ifc) : O.pavs.filter(p => !p.ifc && ANDAR.test(p.nome));
    if (!L.includes(P)) return [P];
    // IFC de arquivos com origem diferente (346): fica só o que está perto do pavimento atual, em planta e em cota
    const c = caixa(P);
    if (c) L = L.filter(p => { if (p === P) return true; const k = caixa(p); if (!k) return false;
      const perto = Math.hypot(k.cx - c.cx, k.cy - c.cy) < Math.max(60, (c.x1 - c.x0 + c.y1 - c.y0));
      const cota = !P.ifc || p.cota == null || P.cota == null || Math.abs(p.cota - P.cota) < 40;
      return perto && cota; });
    return L;
  }
  function cor(k) { return new THREE.Color(window.RX.corDe(k)); }
  function css(v) { return getComputedStyle(document.body).getPropertyValue(v).trim(); }

  function inicia() {
    el = document.createElement('div'); el.id = 'v3d';
    el.style.cssText = 'position:absolute;inset:0;display:none';
    const fig = document.getElementById('fig'); fig.appendChild(el);
    ren = new THREE.WebGLRenderer({ antialias: true }); ren.setPixelRatio(Math.min(2, devicePixelRatio));
    el.appendChild(ren.domElement); ren.domElement.style.cssText = 'width:100%;height:100%;display:block;touch-action:none';
    lab = document.createElement('div'); lab.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden'; el.appendChild(lab);
    const bar = document.createElement('div'); bar.className = 'rad'; bar.style.cssText = 'position:absolute;left:12px;top:12px;margin:0';
    bar.innerHTML = '<button id="b3t" aria-pressed="false">Todos os andares</button><button id="b3s" aria-pressed="false">Separar andares</button><button id="b3c">Enquadrar</button>';
    el.appendChild(bar);
    const nota = document.createElement('div'); nota.className = 'dica'; nota.id = 'n3d'; nota.style.maxWidth = 'calc(100% - 24px)'; el.appendChild(nota);
    cena = new THREE.Scene();
    cam = new THREE.PerspectiveCamera(45, 1, 0.05, 5000); cam.up.set(0, 1, 0);
    ctl = new THREE.OrbitControls(cam, ren.domElement); ctl.enableDamping = true; ctl.dampingFactor = 0.12; ctl.rotateSpeed = 0.55; ctl.zoomSpeed = 0.8; ctl.screenSpacePanning = true;
    ctl.maxPolarAngle = Math.PI * 0.47; ctl.addEventListener('change', desenha);
    // giro suave: o amortecimento precisa de quadros enquanto a câmera ainda anda
    (function gira() { requestAnimationFrame(gira); if (ativo) ctl.update(); })();
    cena.add(new THREE.HemisphereLight(0xffffff, 0x8a8a84, 1.0));
    const sol = new THREE.DirectionalLight(0xffffff, 0.6); sol.position.set(30, 60, 20); cena.add(sol);
    new ResizeObserver(() => { if (ativo) { tamanho(); desenha(); } }).observe(fig);
    document.getElementById('b3t').onclick = e => { todos = !todos; e.target.setAttribute('aria-pressed', todos); monta(true); };
    document.getElementById('b3s').onclick = e => { separa = !separa; e.target.setAttribute('aria-pressed', separa); monta(false); };
    document.getElementById('b3c').onclick = () => enquadra();
    let d0 = null;
    ren.domElement.addEventListener('pointerdown', e => { d0 = [e.clientX, e.clientY]; });
    ren.domElement.addEventListener('pointerup', e => { if (d0 && Math.hypot(e.clientX - d0[0], e.clientY - d0[1]) < 6) toque(e); d0 = null; });
    // a planta 2D escuta toque e roda no #fig: no 3D o evento para aqui
    for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel', 'touchstart', 'touchmove', 'dblclick'])
      el.addEventListener(t, e => e.stopPropagation());
    pronto = true;
  }
  function tamanho() { const W = el.clientWidth || 600, H = el.clientHeight || 400; ren.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); }

  // ---------- geometria ----------
  const V = (x, y, h) => new THREE.Vector3(x, h, -y);
  function monta(reenq) {
    if (raiz) { cena.remove(raiz); raiz.traverse(o => { o.geometry && o.geometry.dispose(); }); }
    raiz = new THREE.Group(); cena.add(raiz); paredes = []; dados = []; marca = null;
    const { O, P, on } = g(); if (!P) return desenha();
    const L = pilha(); const niv = new Map(L.map(p => [p, nivelDe(p, L)]));
    const ord = [...L].sort((a, b) => niv.get(a) - niv.get(b));
    ord.forEach((p, i) => { if (separa) niv.set(p, niv.get(p) + i * 3); });
    let estimado = false;
    for (const p of ord) {
      const z0 = niv.get(p), cur = p === P, pd = p.ifc ? (med(p.comodos.map(c => c.pd).filter(Boolean)) || PD) : PD;
      const op = cur ? 1 : 0.45;
      if (on.has('arquitetura') && p.base.length) {
        const pos = [];
        for (const s of p.base) {
          if (Math.hypot(s[2] - s[0], s[3] - s[1]) < 0.05) continue;
          const a = V(s[0], s[1], z0), b = V(s[2], s[3], z0), c = V(s[2], s[3], z0 + pd), d = V(s[0], s[1], z0 + pd);
          pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z);
        }
        const gm = new THREE.BufferGeometry(); gm.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gm.computeVertexNormals();
        // maquete: parede cheia, como maquete de papel; raio-x: parede quase transparente para ver o que passa dentro
        const mq = modo === 'maquete';
        const m = new THREE.Mesh(gm, new THREE.MeshLambertMaterial(mq ? { color: 0xece8df, side: THREE.DoubleSide, transparent: !cur, opacity: cur ? 1 : 0.25, depthWrite: cur, polygonOffset: true, polygonOffsetFactor: 1 }
          : { color: 0x8c8a82, transparent: true, opacity: cur ? 0.16 : 0.05, side: THREE.DoubleSide, depthWrite: false }));
        m.userData = { pav: p, z0, pd }; raiz.add(m); if (cur) paredes.push(m);
        raiz.add(linhas(p.base.map(s => [V(s[0], s[1], z0 + pd), V(s[2], s[3], z0 + pd)]), '#2a2a27', cur ? (mq ? 0.9 : 0.4) : 0.15));
        raiz.add(linhas(p.base.map(s => [V(s[0], s[1], z0), V(s[2], s[3], z0)]), css('--ink') || '#111', cur ? 0.35 : 0.1));
      }
      if (on.has('comodos')) for (const c of p.comodos) {
        const an = c.poly && c.poly[0]; if (!an || an.length < 3) continue;
        const sh = new THREE.Shape(an.map(q => new THREE.Vector2(q[0], q[1])));
        const gm = new THREE.ShapeGeometry(sh); gm.rotateX(-Math.PI / 2); gm.translate(0, z0 + 0.01, 0);
        const sel = window.RX.st().amb === c;
        const m = new THREE.Mesh(gm, new THREE.MeshLambertMaterial({ color: sel ? 0xffd400 : (modo === 'maquete' ? 0xc9b99a : 0xd9d6cc), transparent: true, opacity: cur ? (modo === 'maquete' ? 0.95 : 0.5) : 0.2, side: THREE.DoubleSide, depthWrite: false }));
        m.userData = { pav: p, z0, pd, piso: true, amb: c }; raiz.add(m); if (cur) paredes.push(m);
      }
      if (on.has('estrutura')) {
        for (const c of p.pilares) {
          if (!c.poly || c.poly.length < 3) continue;
          const gm = new THREE.ExtrudeGeometry(new THREE.Shape(c.poly.map(q => new THREE.Vector2(q[0], q[1]))), { depth: pd, bevelEnabled: false });
          gm.rotateX(-Math.PI / 2); gm.translate(0, z0, 0);
          raiz.add(new THREE.Mesh(gm, new THREE.MeshLambertMaterial({ color: 0x8d8d86, transparent: !cur, opacity: cur ? 1 : 0.4 })));
          dados.push({ t: 'pilar', n: c.n, poly: c.poly, z: [z0, z0 + pd], pav: p });
        }
        const vs = p.vigas.filter(v => v.p.length >= 2);
        raiz.add(linhas(vs.flatMap(v => pares(v.p).map(([a, b]) => [V(a[0], a[1], z0 + pd - 0.15), V(b[0], b[1], z0 + pd - 0.15)])), '#55554f', cur ? 0.9 : 0.3));
        vs.forEach(v => dados.push({ t: 'viga', n: v.n, p: v.p, h: z0 + pd - 0.15, pav: p }));
        for (const L2 of p.lajes || []) placa(L2, z0 + pd, 0xb9b8b0, cur ? 0.35 : 0.12);
      }
      if (on.has('telhado')) for (const L2 of p.telhado || []) placa(L2, z0 + pd + 0.6, 0xb5651d, cur ? 0.5 : 0.2);
      // tubos e eletrodutos
      const porSis = {};
      for (const r of p.rotas) {
        if (!on.has(r.s) || modo === 'maquete') continue;
        let h;
        if (r.z && p.ifc) h = (r.z[0] + r.z[1]) / 2; else { h = z0 + (ALT[r.s] ?? 0.4); estimado = true; }
        (porSis[r.s] = porSis[r.s] || []).push(...pares(r.p).map(([a, b]) => [V(a[0], a[1], h), V(b[0], b[1], h)]));
        dados.push({ t: 'rota', s: r.s, p: r.p, h, pav: p, est: !(r.z && p.ifc) });
      }
      for (const k in porSis) raiz.add(modo === 'raiox' && cur ? tubos(porSis[k], window.RX.corDe(k), /eletro|fiação/.test(k) ? 0.02 : 0.035) : linhas(porSis[k], window.RX.corDe(k), cur ? 1 : 0.35));
      if (on.has('equip') && p.equip.length && modo === 'raiox') {
        const pos = [], col = [];
        for (const q of p.equip) {
          const h = z0 + (q.z != null ? q.z / 100 : (ALT_EQ[q.t] ?? 1.0)); const v = V(q.x, q.y, h); pos.push(v.x, v.y, v.z);
          const c = new THREE.Color(window.RX.corDe(q.s && q.s !== 'eletroduto' ? q.s : 'equip')); col.push(c.r, c.g, c.b);
          dados.push({ t: 'peça', n: q.t, x: q.x, y: q.y, h, pav: p });
        }
        const gm = new THREE.BufferGeometry(); gm.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gm.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        raiz.add(new THREE.Points(gm, new THREE.PointsMaterial({ size: 0.18, vertexColors: true, transparent: true, opacity: cur ? 1 : 0.35 })));
      }
    }
    const n = document.getElementById('n3d');
    const al = ord.filter(p => p.alinhado && p.alinhado.metodo === 'centro do desenho').map(p => p.nome);
    n.textContent = (estimado ? 'Altura de tubo e eletroduto do DWG é convenção (o desenho não diz). ' : P.ifc ? 'Alturas do modelo IFC. ' : '') +
      (al.length ? 'Alinhado pelo centro, sem registro: ' + al.join(', ') + '. ' : '') + (modo === 'maquete' ? 'Toque num ambiente para ver a ficha.' : 'Toque na parede para saber se pode furar.');
    if (modo === 'maquete') n.textContent = n.textContent.replace(/Altura de tubo[^.]*\. /, '');
    if (reenq || !cam.userData.ok) enquadra(); else desenha();
    rotulos();
  }
  function placa(an, h, c, op) {
    if (!an || an.length < 3) return;
    const gm = new THREE.ShapeGeometry(new THREE.Shape(an.map(q => new THREE.Vector2(q[0], q[1])))); gm.rotateX(-Math.PI / 2); gm.translate(0, h, 0);
    raiz.add(new THREE.Mesh(gm, new THREE.MeshLambertMaterial({ color: c, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false })));
  }
  // tubo com espessura: um cilindro por trecho, todos numa malha só (instanciada)
  function tubos(segs, c, r) {
    const n = Math.min(segs.length, 60000);
    const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(r, r, 1, 8, 1, true), new THREE.MeshLambertMaterial({ color: new THREE.Color(c) }), n);
    const M = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), sc = new THREE.Vector3(), mid = new THREE.Vector3(), dir = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const [a, b] = segs[i]; dir.subVectors(b, a); const L = dir.length() || 1e-4;
      q.setFromUnitVectors(up, dir.clone().normalize()); sc.set(1, L, 1); mid.addVectors(a, b).multiplyScalar(0.5);
      M.compose(mid, q, sc); im.setMatrixAt(i, M);
    }
    im.instanceMatrix.needsUpdate = true; im.raycast = () => {}; return im;
  }
  function pares(p) { const o = []; for (let i = 1; i < p.length; i++) o.push([p[i - 1], p[i]]); return o; }
  function linhas(segs, c, op) {
    const pos = new Float32Array(segs.length * 6); segs.forEach(([a, b], i) => pos.set([a.x, a.y, a.z, b.x, b.y, b.z], i * 6));
    const gm = new THREE.BufferGeometry(); gm.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return new THREE.LineSegments(gm, new THREE.LineBasicMaterial({ color: new THREE.Color(c), transparent: op < 1, opacity: op }));
  }
  function med(a) { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; }

  function enquadra() {
    const { P } = g(); const k = P && caixa(P); let b;
    if (k) { const L = pilha(); const niv = L.map(p => nivelDe(p, L)); const z0 = Math.min(...niv), z1 = Math.max(...niv) + PD + (separa ? L.length * 3 : 0);
      b = new THREE.Box3(new THREE.Vector3(k.x0, z0, -k.y1), new THREE.Vector3(k.x1, z1, -k.y0)); }
    else b = new THREE.Box3().setFromObject(raiz);
    if (b.isEmpty()) return desenha();
    const c = b.getCenter(new THREE.Vector3()), r = b.getSize(new THREE.Vector3()).length() / 2 || 10;
    ctl.target.copy(c); cam.position.set(c.x + r * 1.1, c.y + r * 1.6, c.z + r * 1.9); cam.near = r / 500; cam.far = r * 20; cam.updateProjectionMatrix(); ctl.minDistance = r * 0.15; ctl.maxDistance = r * 6;
    cam.userData.ok = true; ctl.update(); desenha();
  }
  function desenha() {
    if (!ativo || !ren) return;
    ren.setClearColor(new THREE.Color(css('--bg') || '#fff'));
    ren.render(cena, cam); posRotulos();
  }
  // nome e área do cômodo do pavimento atual, como etiqueta presa ao piso
  let etiq = [];
  function rotulos() {
    lab.innerHTML = ''; etiq = [];
    const { P, on } = g(); if (!P || !on.has('comodos')) return;
    const L = pilha(), z0 = nivelDe(P, L) + (separa ? [...L].sort((a, b) => nivelDe(a, L) - nivelDe(b, L)).indexOf(P) * 3 : 0);
    for (const c of P.comodos.slice(0, 60)) {
      const d = document.createElement('div');
      d.style.cssText = 'position:absolute;transform:translate(-50%,-50%);font:600 12px/1.15 "Hanken Grotesk",sans-serif;text-align:center;color:var(--ink);text-shadow:0 0 3px var(--bg),0 0 3px var(--bg);white-space:nowrap';
      d.textContent = c.n; const a = window.RX.areaTxt(c); if (a) { const s = document.createElement('div'); s.style.fontWeight = 400; s.textContent = a; d.appendChild(s); }
      lab.appendChild(d); etiq.push([d, V(c.x, c.y, z0 + 0.05)]);
    }
    posRotulos();
  }
  function posRotulos() {
    if (!etiq.length) return; const W = el.clientWidth, H = el.clientHeight;
    for (const [d, v] of etiq) { const p = v.clone().project(cam); const vis = p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05;
      d.style.display = vis ? '' : 'none'; if (vis) { d.style.left = ((p.x + 1) / 2 * W) + 'px'; d.style.top = ((1 - p.y) / 2 * H) + 'px'; } }
  }

  // ---------- posso furar aqui? ----------
  function toque(e) {
    const r = ren.domElement.getBoundingClientRect();
    const m = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    const rc = new THREE.Raycaster(); rc.setFromCamera(m, cam);
    const hit = rc.intersectObjects(paredes, false)[0]; if (!hit) return;
    const q = hit.point, x = q.x, y = -q.z, h = q.y, ud = hit.object.userData;
    // ambiente do ponto: o piso tocado, ou o piso em que o ponto da parede cai
    const amb = ud.amb || (ud.pav.comodos || []).find(c => c.poly && c.poly.some(pg => dentro(x, y, pg)));
    window.RX.ficha(amb || null);
    if (modo === 'maquete') { monta(false); return; }
    if (marca) raiz.remove(marca);
    marca = new THREE.Mesh(new THREE.SphereGeometry(window.RX.st().raio, 20, 14), new THREE.MeshBasicMaterial({ color: 0xffd400, transparent: true, opacity: 0.55, depthTest: false }));
    marca.position.copy(q); raiz.add(marca); desenha();
    julga(x, y, h, ud);
  }
  function dSeg(px, py, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy; let t = l ? ((px - a[0]) * dx + (py - a[1]) * dy) / l : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy); }
  function dentro(px, py, pl) { let c = false; for (let i = 0, j = pl.length - 1; i < pl.length; j = i++) { const [xi, yi] = pl[i], [xj, yj] = pl[j]; if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) c = !c; } return c; }
  function julga(x, y, h, ud) {
    const raio = window.RX.st().raio, achados = [];
    for (const d of dados) {
      if (d.pav !== ud.pav) continue;
      let dist;
      if (d.t === 'rota') { let m = 1e9; for (const [a, b] of pares(d.p)) m = Math.min(m, dSeg(x, y, a, b)); dist = Math.hypot(m, h - d.h); }
      else if (d.t === 'viga') { let m = 1e9; for (const [a, b] of pares(d.p)) m = Math.min(m, dSeg(x, y, a, b)); dist = Math.hypot(m, Math.max(0, d.h - 0.3 - h)); }
      else if (d.t === 'pilar') { let m = dentro(x, y, d.poly) ? 0 : 1e9; if (m) for (const [a, b] of pares([...d.poly, d.poly[0]])) m = Math.min(m, dSeg(x, y, a, b)); dist = m; }
      else dist = Math.hypot(x - d.x, y - d.y, h - d.h);
      if (dist < raio * 3) achados.push([dist, d]);
    }
    achados.sort((a, b) => a[0] - b[0]);
    const perto = achados.filter(a => a[0] <= raio), meio = achados.filter(a => a[0] > raio && a[0] <= raio * 2);
    const nome = d => d.t === 'rota' ? (window.RX.nomeSis(d.s) + (d.est ? ' (altura estimada)' : '')) : d.t === 'pilar' ? 'Pilar ' + (d.n || '') : d.t === 'viga' ? 'Viga ' + (d.n || '') : (d.n || 'peça');
    const cls = perto.length ? 'nao' : meio.length ? 'cui' : 'ok';
    const tit = perto.length ? 'Não fure aqui' : meio.length ? 'Cuidado' : 'Livre no raio de ' + Math.round(raio * 100) + ' cm';
    const vis = []; const seen = new Set();
    for (const [dd, d] of achados) { const k = nome(d); if (seen.has(k)) continue; seen.add(k); vis.push('<li>' + window.RX.esc(k) + ' a ' + Math.round(dd * 100) + ' cm</li>'); if (vis.length > 6) break; }
    const v = document.getElementById('ver'); v.className = 'ver ' + cls;
    v.innerHTML = '<b>' + tit + '</b><p class="note" style="margin:4px 0 0">Ponto a ' + (h - ud.z0).toFixed(2).replace('.', ',') + ' m do piso, ' + window.RX.esc(ud.pav.nome) + '.</p>' + (vis.length ? '<ul>' + vis.join('') + '</ul>' : '');
  }

  // ---------- API ----------
  window.RX3D = {
    liga(m) { if (!pronto) inicia(); const novo = m && m !== modo; if (m) modo = m; ativo = true; el.style.display = ''; tamanho(); monta(novo || !cam.userData.ok); },
    get modo() { return modo; },
    desliga() { ativo = false; if (el) el.style.display = 'none'; },
    atualiza(nova) { if (ativo) monta(!!nova); },
    get ativo() { return ativo; }
  };
})();
