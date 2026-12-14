/* Modelo IFC: a geometria real do modelo BIM (convertida para glTF), com móveis, portas, janelas e escada.
   Mostra até o pavimento escolhido na barra de cima; tocar num elemento mostra o que ele é, e tocar num ambiente
   (piso) abre a mesma ficha de área, pé-direito e volume da planta. Depende de window.RX, THREE, OrbitControls e GLTFLoader. */
(function () {
  const GRUPOS = [
    { k: 'par', n: 'Paredes', c: '#D9D4CC', t: ['IfcWallStandardCase', 'IfcWall'] },
    { k: 'laj', n: 'Lajes e pisos', c: '#A7B0BA', t: ['IfcSlab'] },
    { k: 'cob', n: 'Telhado', c: '#9C5B43', t: ['IfcRoof'] },
    { k: 'jan', n: 'Janelas', c: '#6FA8DC', t: ['IfcWindow'] },
    { k: 'por', n: 'Portas', c: '#B07A45', t: ['IfcDoor'] },
    { k: 'esc', n: 'Escada e guarda-corpo', c: '#7E8C99', t: ['IfcStair', 'IfcStairFlight', 'IfcRailing', 'IfcMember'] },
    { k: 'est', n: 'Estrutura', c: '#E08A2E', t: ['IfcBeam', 'IfcFooting', 'IfcColumn'] },
    { k: 'for', n: 'Forros', c: '#ECE7DD', t: ['IfcCovering'] },
    { k: 'mob', n: 'Mobiliário', c: '#8FA67A', t: ['IfcFurnishingElement'] },
    { k: 'amb', n: 'Ambientes', c: '#2F6FD0', t: ['IfcSpace'] }];
  const TIPO = { IfcWallStandardCase: 'Parede', IfcWall: 'Parede', IfcSlab: 'Laje / piso', IfcRoof: 'Telhado', IfcWindow: 'Janela', IfcDoor: 'Porta', IfcStair: 'Escada',
    IfcStairFlight: 'Lance de escada', IfcRailing: 'Guarda-corpo', IfcMember: 'Montante', IfcBeam: 'Viga', IfcFooting: 'Sapata / fundação', IfcCovering: 'Forro',
    IfcFurnishingElement: 'Mobiliário', IfcSpace: 'Ambiente' };
  const ORDEM = ['fundação', 'inferior', 'térreo', 'mezanino', 'superior', 'cobertura'];
  const PAVN = { 'T/FDN': 'fundação', 'Level 1': 'térreo', 'Level 2': 'superior', 'Roof': 'cobertura' };
  const g2k = {}; GRUPOS.forEach(g => g.t.forEach(t => g2k[t] = g.k));
  const vis = {}; GRUPOS.forEach(g => vis[g.k] = g.k !== 'amb' && g.k !== 'for');
  let el, ren, cena, cam, ctl, ativo = false, obra = null, els = [], raiz = null, sel = null, selMat = null, painel;

  function inicia() {
    el = document.createElement('div'); el.style.cssText = 'position:absolute;inset:0;display:none';
    document.getElementById('fig').appendChild(el);
    ren = new THREE.WebGLRenderer({ antialias: true }); ren.setPixelRatio(Math.min(2, devicePixelRatio));
    el.appendChild(ren.domElement); ren.domElement.style.cssText = 'width:100%;height:100%;display:block;touch-action:none';
    painel = document.createElement('div'); painel.className = 'rad'; painel.style.cssText = 'position:absolute;left:12px;top:12px;margin:0;max-width:calc(100% - 24px)';
    el.appendChild(painel);
    const nota = document.createElement('div'); nota.className = 'dica'; nota.id = 'nifc'; el.appendChild(nota);
    cena = new THREE.Scene(); cam = new THREE.PerspectiveCamera(40, 1, 0.1, 2000); ctl = new THREE.OrbitControls(cam, ren.domElement); ctl.enableDamping = true;
    cena.add(new THREE.HemisphereLight(0xffffff, 0x8a8f96, 0.85)); const sol = new THREE.DirectionalLight(0xffffff, 0.75); sol.position.set(30, 50, 20); cena.add(sol);
    new ResizeObserver(tam).observe(el);
    for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel', 'touchstart', 'touchmove', 'dblclick']) el.addEventListener(t, e => e.stopPropagation());
    let d0 = null;
    ren.domElement.addEventListener('pointerdown', e => d0 = [e.clientX, e.clientY]);
    ren.domElement.addEventListener('pointerup', e => { if (d0 && Math.hypot(e.clientX - d0[0], e.clientY - d0[1]) < 6) toque(e); d0 = null; });
    (function loop() { requestAnimationFrame(loop); if (!ativo) return; ctl.update(); ren.setClearColor(new THREE.Color(getComputedStyle(document.body).backgroundColor || '#fff')); ren.render(cena, cam); })();
  }
  function tam() { const w = el.clientWidth || 600, h = el.clientHeight || 400; ren.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }

  async function carrega(O) {
    if (raiz) { cena.remove(raiz); raiz = null; els = []; }
    document.getElementById('nifc').textContent = 'Carregando o modelo…';
    const [meta, b64] = await Promise.all([fetch('data/' + O.modelo_meta).then(r => r.json()), fetch('data/' + O.modelo).then(r => r.text())]);
    const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer;
    await new Promise((ok, erro) => new THREE.GLTFLoader().parse(bin, '', gl => {
      raiz = gl.scene; cena.add(raiz);
      const edge = new THREE.LineBasicMaterial({ color: 0x2a323b, transparent: true, opacity: 0.55 });
      raiz.traverse(o => {
        if (!o.isMesh) return;
        let p = o, info = null; while (p && !info) { info = p.name && meta[p.name]; if (!info) p = p.parent; }
        if (!info) { o.visible = false; return; }
        const [tipo, pav, nome] = info, k = g2k[tipo] || 'mob', gr = GRUPOS.find(x => x.k === k), tr = k === 'jan' || k === 'amb';
        o.geometry.computeVertexNormals();
        if (k !== 'amb') { const ed = new THREE.LineSegments(new THREE.EdgesGeometry(o.geometry, 25), edge); ed.raycast = () => {}; o.add(ed); }
        o.material = new THREE.MeshLambertMaterial({ color: gr.c, transparent: tr, opacity: k === 'amb' ? 0.25 : (k === 'jan' ? 0.55 : 1), side: THREE.DoubleSide, depthWrite: !tr });
        o.userData = { tipo, pav: PAVN[pav] || pav, nome, k }; els.push(o);
      });
      const box = new THREE.Box3().setFromObject(raiz), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()).length();
      ctl.target.copy(c); cam.position.set(c.x + s * 0.55, c.y + s * 0.45, c.z + s * 0.65); cam.near = s / 500; cam.far = s * 20; cam.updateProjectionMatrix();
      ok();
    }, erro));
    obra = O.obra;
    painel.innerHTML = GRUPOS.map(gr => '<button data-k="' + gr.k + '" aria-pressed="' + vis[gr.k] + '">' + gr.n + '</button>').join('');
    painel.querySelectorAll('button').forEach(b => b.onclick = () => { vis[b.dataset.k] = !vis[b.dataset.k]; b.setAttribute('aria-pressed', vis[b.dataset.k]); aplica(); });
    document.getElementById('nifc').textContent = 'Geometria do modelo IFC, sem nada estimado. Mostra até o pavimento escolhido. Toque num elemento ou num ambiente.';
  }
  function aplica() {
    const P = window.RX.st().P; const ate = Math.max(0, ORDEM.indexOf(P ? P.nome : 'cobertura'));
    els.forEach(o => { const i = ORDEM.indexOf(o.userData.pav); o.visible = vis[o.userData.k] && (i < 0 || i <= ate); });
  }
  function toque(e) {
    const r = ren.domElement.getBoundingClientRect(), m = new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    const rc = new THREE.Raycaster(); rc.setFromCamera(m, cam);
    const vs = els.filter(o => o.visible);
    const hit = rc.intersectObjects(vs.filter(o => o.userData.k !== 'amb'), false)[0] || rc.intersectObjects(vs, false)[0];
    if (sel) { sel.material = selMat; sel = null; }
    if (!hit) return;
    sel = hit.object; selMat = sel.material; sel.material = selMat.clone(); sel.material.color.set('#E5484D'); sel.material.opacity = 1; sel.material.transparent = false;
    const u = sel.userData, { O } = window.RX.st();
    // ambiente: a ficha completa vem da planta (mesmo dado); outro elemento: o que ele é
    let c = null;
    if (u.k === 'amb') c = O.pavs.flatMap(p => p.comodos).find(q => q.n === u.nome);
    else { const p = hit.point, x = p.x, y = -p.z; const pv = O.pavs.find(q => q.nome === u.pav); c = pv && pv.comodos.find(q => q.poly && q.poly.some(pg => dentro(x, y, pg))); }
    window.RX.ficha(c || null);
    const v = document.getElementById('ver'); v.className = 'ver';
    v.innerHTML = '<b>' + window.RX.esc(TIPO[u.tipo] || u.tipo) + '</b><p class="note" style="margin:4px 0 0">' + window.RX.esc(u.nome) + ' · ' + window.RX.esc(u.pav) +
      '</p><p class="note" style="margin:4px 0 0">No modelo IFC a parede é o elemento inteiro; tubulação só aparece se o modelo de instalações vier junto.</p>';
  }
  function dentro(px, py, pl) { let c = false; for (let i = 0, j = pl.length - 1; i < pl.length; j = i++) { const [xi, yi] = pl[i], [xj, yj] = pl[j]; if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) c = !c; } return c; }

  window.MODELO = {
    async liga(O) { if (!el) inicia(); ativo = true; el.style.display = ''; tam(); if (obra !== O.obra) await carrega(O); aplica(); },
    desliga() { ativo = false; if (el) el.style.display = 'none'; },
    atualiza() { if (ativo) aplica(); }
  };
})();
