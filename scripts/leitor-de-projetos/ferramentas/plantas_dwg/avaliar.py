import sys,re,json,math,ezdxf,shapely,numpy as np
from shapely.geometry import LineString,Point,box
from shapely.ops import unary_union,polygonize
import os as _os;_A=_os.path.dirname(_os.path.abspath(__file__));sys.path.insert(0,_A);sys.path.insert(0,_os.path.dirname(_A))
from composicao_faces import compor
from nome_rotulo import nome_do_rotulo
SK={'ACHURIA','COTA','COTAS','TEXTO','Hojas','Layout','LOTES','DEFPOINTS','PJ','Vegetação','HATCH'}
AREA=re.compile(r'(?:\bA|\bÁ|ÁREA|AREA)\s*[:=]\s*([\d.]+,\d+|\d+)\s*m',re.I)
def ler(path):
    d=ezdxf.readfile(path);segs=[];T=[];global LAY;LAY=[]
    def w(es,dep=0):
        for e in es:
            t=e.dxftype();ly=e.dxf.layer
            if t=='INSERT' and dep<4:
                try:w(e.virtual_entities(),dep+1)
                except:pass
            elif t in('MTEXT','TEXT'):
                try:T.append((e.dxf.insert.x,e.dxf.insert.y,e.text if t=='MTEXT' else e.dxf.text))
                except:pass
            elif ly in SK or re.search(r'vegeta|m[óo]vei|mobil|terreno|curva|nivel|topog|hachura',ly,re.I):continue
            elif t=='LINE':LAY.append(ly);segs.append(((e.dxf.start.x,e.dxf.start.y),(e.dxf.end.x,e.dxf.end.y)))
            elif t=='LWPOLYLINE':
                q=[(v[0],v[1]) for v in e.get_points()]
                if e.closed and q:q.append(q[0])
                LAY.extend([ly]*max(0,len(q)-1));segs.extend(zip(q,q[1:]))
            elif t=='ARC':
                c=e.dxf.center;r=e.dxf.radius;a0=e.dxf.start_angle;a1=e.dxf.end_angle
                if a1<=a0:a1+=360
                n=max(3,int((a1-a0)/20));pts=[(c.x+r*math.cos(math.radians(a0+(a1-a0)*k/n)),c.y+r*math.sin(math.radians(a0+(a1-a0)*k/n))) for k in range(n+1)]
                LAY.extend([ly]*n);segs.extend(zip(pts,pts[1:]))
    w(d.modelspace());return segs,T
def _poly(bs):
    if bs is None:return None
    g=bs if hasattr(bs,'geom_type') else (bs[2] if len(bs)>2 else None)
    if g is None:return None
    try:
        g=g.simplify(0.02)
        gs=list(g.geoms) if hasattr(g,'geoms') else [g]
        return [[[round(x,2),round(y,2)] for x,y in q.exterior.coords] for q in gs if hasattr(q,'exterior')]
    except Exception:return None
import time as _T0;_TT=_T0.time()
EV=[]
def ev(etapa,**d):
    # evento estruturado: cada agente/etapa registra o que viu e o que decidiu
    e=dict(t=round(_T0.time()-_TT,2),etapa=etapa,**d);EV.append(e);return e
def _log(*a):
    import sys as _z;print('[%6.1fs]'%(_T0.time()-_TT),*a,file=_z.stderr,flush=True)
def avaliar(path):
    _log('lendo arquivo');segs,T=ler(path);S=[];LY=list(LAY);_log('lido',len(segs),'linhas',len(T),'textos');ev('leitura',linhas=len(segs),textos=len(T))
    for x,y,tx in T:
        m=AREA.search(tx.replace('\\P',' \n '))
        if m:
            a=float(m.group(1).replace('.','').replace(',','.'))
            nm=nome_do_rotulo(tx)
            if 0.8<a<2000:S.append(dict(n=nm,a=a,x=x,y=y))
    # formato 2: nome e área em textos separados ("SALA" e, logo abaixo, "12,50 m²")
    usados={(round(s['x']),round(s['y'])) for s in S}
    SOLO=re.compile(r'^\s*(?:[ÁAáa]rea\s*[:=]?\s*)?([\d.]+,\d+|\d+)\s*m\s*[²2]\s*$',re.I)
    TX=[(x,y,re.sub(r'\\[A-Za-z][^;\\]*;','',tx).replace('\\P',' ').replace('{','').replace('}','').strip()) for x,y,tx in T]
    nomes=[(x,y,s) for x,y,s in TX if (re.search(r'[A-Za-zÀ-ú]{3}',s) or re.match(r'^(BH|WC|BWC|LAV|DEP)\b',s)) and not SOLO.match(s) and len(s)<40 and not re.match(r'^[PJ][A-Z]{1,3}\d{2,3}$',s) and not re.search(r'proje|existente|rampa|passeio|corte|escala|rebaix|entrada|muret|terreno|calha|laje|cobertura',s,re.I)]
    if nomes:
        from scipy.spatial import cKDTree as _K
        K=_K([[x,y] for x,y,_ in nomes])
        for x,y,s in TX:
            m=SOLO.match(s)
            if not m:continue
            a_=float(m.group(1).replace('.','').replace(',','.'))
            if not 0.8<a_<2000:continue
            if (round(x),round(y)) in usados:continue
            # unidade do desenho ainda desconhecida: tenta raios em 3 escalas e usa o mais próximo acima/ao lado
            for raio in (2.5,250,2500):
                idx=K.query_ball_point([x,y],raio)
                if idx:break
            if not idx:continue
            j=min(idx,key=lambda i:(nomes[i][0]-x)**2+(nomes[i][1]-y)**2)
            S.append(dict(n=nomes[j][2],a=a_,x=nomes[j][0],y=nomes[j][1]-0.0))
    # limpeza de nomes: \U+00C3 vira Ã, tira "A=..." do fim, descarta linha de quadro de áreas ("PISCINA:.....")
    _dec=lambda t:re.sub(r'\\U\+([0-9A-Fa-f]{4})',lambda m:chr(int(m.group(1),16)),t)
    S2=[]
    for s_ in S:
        n_=_dec(s_['n']).strip()
        if re.search(r'\.{3,}|:\s*$',n_) and re.search(r'\.{3,}',n_):continue
        n_=re.sub(r'\s*[ÁAáa]\s*=.*$','',n_).strip(' :-')
        if not re.search(r'[A-Za-zÀ-ú]{2}',n_) or re.match(r'^[ÁAáa]\s*=',s_['n'].strip()) and not n_:
            if nomes:
                for raio in (2.5,250,2500):
                    idx=K.query_ball_point([s_['x'],s_['y']],raio)
                    if idx:break
                if idx:
                    j=min(idx,key=lambda i:(nomes[i][0]-s_['x'])**2+(nomes[i][1]-s_['y'])**2);n_=nomes[j][2]
                else:n_='(sem nome)'
            else:n_='(sem nome)'
        s_['n']=n_;S2.append(s_)
    S=S2
    from collections import defaultdict as _dd
    _ar=_dd(set)
    for s in S:_ar[s['n'].strip().upper()].add(round(s['a'],1))
    NAOCOMODO=re.compile(r'cnpj|cpf|ltda|\bcrea\b|\bcau\b|propriet|requerente|terras d|\bterreno\b|\bprojeto\b|\bobra\b|taxa|ocupa|permeab|total|quadro|\bart\b|resp\.?\s*t[eé]c',re.I)
    # nome com 3 áreas diferentes costuma ser linha de quadro de áreas, mas casa tem vários banheiros (251: quatro)
    from paredes import AMB
    S=[s for s in S if not NAOCOMODO.search(s['n']) and (len(_ar[s['n'].strip().upper()])<3 or AMB.match(s['n'])) and len(s['n'].split())<=5]
    TXL=[re.sub(r'\\[A-Za-z][^;\\]*;|[{}]','',tx).replace('\\P',' ').strip() for _,_,tx in T]
    notas=[]
    if any(re.search(r'mezanin',s,re.I) for s in TXL):notas.append('mezanino')
    if any(re.search(r'\b(sobe|desce)\b',s,re.I) for s in TXL):notas.append('escada (sobe/desce)')
    if any(re.search(r'gradil|guarda.?corpo',s,re.I) for s in TXL):notas.append('guarda-corpo')
    if any(re.search(r'\bvazio\b|p\.?\s?d\.?\s*duplo|duplo p',s,re.I) for s in TXL):notas.append('vazio/pé-direito duplo')
    for s in S:
        m=re.search(r'P\.?D\.?\s*[:=]?\s*(\d+[,.]\d+)',s['n'],re.I)
        if m and float(m.group(1).replace(',','.'))>=4.5:notas.append('pé-direito '+m.group(1)+' em '+s['n'][:20])
    if len(S)<4:return dict(arq=path,rotulos=len(S),notas=notas,aviso='sem área escrita para conferir' if len(S)==0 else 'poucos rótulos para conferir',textos=len(T))
    P=np.array([[s['x'],s['y']] for s in S]);from scipy.spatial import cKDTree
    nn=cKDTree(P).query(P,k=2)[0][:,1];med=float(np.median(nn))
    esc=1.0 if 1<=med<=30 else 0.01 if 100<=med<=3000 else 0.001 if med>3000 else 1.0
    # plantas: agrupa rótulos por proximidade (≤ 20 m)
    lim=20/esc;lab=list(range(len(S)))
    def f(i):
        while lab[i]!=i:lab[i]=lab[lab[i]];i=lab[i]
        return i
    tr=cKDTree(P)
    for i,j in tr.query_pairs(lim):lab[f(i)]=f(j)
    grupos={}
    for i in range(len(S)):grupos.setdefault(f(i),[]).append(i)
    res=[];plantas=[]
    allseg=[LineString(s) for s in segs if s[0]!=s[1]]
    _cam_prev=None;_log('grupos',len(grupos),'rotulos',len(S));ev('rotulos',total=len(S),grupos=len(grupos),nomes=[x['n'][:24] for x in S][:80])
    for g in grupos.values():
        _log('grupo início',len(g),'rótulos');_gi=len(plantas)
        if len(g)<4:ev('grupo',grupo=_gi,rotulos=len(g),pulado='menos de 4 rótulos');continue
        xs=P[g,0];ys=P[g,1];pad=4/esc
        B=box(xs.min()-pad,ys.min()-pad,xs.max()+pad,ys.max()+pad)
        idxs=[k for k,l in enumerate(allseg) if B.intersects(l)]
        if len(idxs)>60000:ev('grupo',grupo=_gi,rotulos=len(g),pulado='mais de 60 mil linhas');continue
        import sys as _s
        porl={}
        for k in idxs:porl.setdefault(LY[k],[]).append(allseg[k])
        ptsd=lambda s:[(s['x']+dx/esc,s['y']+dy/esc) for dx,dy in((0,0),(0.6,-0.3),(-0.6,-0.3),(0,-0.6),(0.6,0.3),(0,0.4),(1.2,-0.4),(0,-1.0),(0.9,-0.9),(-0.9,-0.9),(0.9,0.9),(-0.9,0.9),(0,1.0),(1.5,0),(-1.5,0))]
        _arv={}
        def _dentro(F,pt):
            k=id(F)
            if k not in _arv:
                from shapely.strtree import STRtree as _S2
                _arv[k]=(F,_S2(F) if F else None)
            F_,T_=_arv[k]
            if T_ is None:return []
            P_=Point(pt);return [F_[int(j)] for j in T_.query(P_) if F_[int(j)].contains(P_)]
        _fc={}
        def facas(layers,tm=0,rapida=False):
            ck=(tuple(sorted(layers)),tm,rapida)
            if ck in _fc:return _fc[ck]
            _fc[ck]=_facas(layers,tm,rapida);return _fc[ck]
        def _facas(layers,tm=0,rapida=False):
            L=[l for ly in layers for l in porl.get(ly,[])]
            if not L:return []
            if not tm:return [x for x in polygonize(shapely.set_precision(unary_union(L),0.01/esc)) if 0.05<x.area*esc*esc<600]
            # 334: 72 mil linhas com buffer de vão travou mais de 30 min no polygonize; acima do teto, sem variante de vão
            if len(L)>25000:ev('faces_vao_pulado',linhas=len(L),vao=tm);return []
            tt=tm/esc
            if rapida:
                # só para comparar camadas: os vãos fechados são os buracos da união, ~15x mais rápido que o polygonize
                U=shapely.union_all(shapely.buffer(L,tt,quad_segs=2))
                return [x for x in (shapely.Polygon(r) for q in getattr(U,'geoms',[U]) for r in q.interiors) if 0.3<x.area*esc*esc<600]
            return [x for x in polygonize(unary_union([l.buffer(tt).boundary for l in L])) if 0.3<x.area*esc*esc<600]
        def preench(z,outras_):
            if not z.interiors:return z
            from shapely.geometry import Polygon
            pf=Polygon(z.exterior)
            return z if any(pf.contains(Point(o)) for o in outras_) else pf
        def melhor_sala(F,i,g):
            s=S[i];sc=s['a']/(esc*esc);outras=[(S[j]['x'],S[j]['y']) for j in g if j!=i]
            best=None
            for pt in ptsd(s):
                for z in _dentro(F,pt):
                    if True:
                        zz=preench(z,outras);e=abs(zz.area-sc)
                        if best is None or e<best[0]:best=(e,zz.area*esc*esc,zz,'face')
                c=compor(F,pt,sc,outras,[])
                if c:
                    e=abs(c['area']-sc)
                    if best is None or e<best[0]:best=(e,c['area']*esc*esc,c['geom'],'comp')
            return best
        def pontua(layers,passar=-1):
            # passar: marca a bater; quando nem acertando o resto passa dela, para (o valor devolvido não é usado)
            F=facas(layers);F1=None;tt=0.12/esc;n=0;_bc={}
            for k_,i in enumerate(g):
                if n+len(g)-k_<=passar:break
                b_=melhor_sala(F,i,g);bestd=abs(b_[1]-S[i]['a'])/S[i]['a'] if b_ else 9
                if bestd>0.03:
                    if F1 is None:F1=facas(layers,0.12,True)  # a variante com vão é a conta cara: só quando precisa
                    for pt in ptsd(S[i])[:7]:
                        for z in _dentro(F1,pt):
                            if True:
                                ba=_bc.get(id(z))
                                if ba is None:ba=_bc[id(z)]=z.buffer(tt).area*esc*esc
                                bestd=min(bestd,abs(ba-S[i]['a'])/S[i]['a'])
                if bestd<=0.03:n+=1
            return n
        RUIDO=re.compile(r'patt|furn|hatch|anno|dims|iden|symb|grid|elev|ceil|plnt|fixt|casew|equp|mobil|m[óo]vei|textur|cota|text|legend|vegeta|paisag|forro|piso|revest|layout|viewport|defpoints|lote|eixo',re.I)
        PAREDE=re.compile(r'pared|wall|alven|muro|arest|a-door|a-glaz|door|glaz|janel|porta|esquadr|a-genm|struct|colun|pilar|contorno|arq\b',re.I)
        todas=[k for k,v in porl.items() if len(v)>=3]
        parede=[k for k in todas if PAREDE.search(k)]
        limpo=[k for k in todas if PAREDE.search(k) or (not RUIDO.search(k) and len(porl[k])<=12000)]
        cands=[c for c in (parede,limpo,todas if sum(len(porl[k]) for k in todas)<30000 else None) if c]
        import time as _tm;_t0=_tm.time();melhor=None
        # mesma prancha, mesma convenção de camadas: se as camadas do grupo anterior já fecham 80% dos rótulos daqui, não refaz a busca
        if _cam_prev and all(k in porl for k in _cam_prev):
            _sp=pontua(list(_cam_prev))
            ev('camadas_reuso',grupo=_gi,acertos=_sp,de=len(g),aceito=_sp>=0.8*len(g))
            if _sp>=0.8*len(g):melhor=(_sp,list(_cam_prev));cands=[]
        for ini in cands:
            if melhor and melhor[0]==len(g):break  # já acertou todos: outra combinação não ganha
            cur=list(ini);sc_=pontua(cur);mel=True;ev('camadas_inicio',grupo=_gi,camadas=len(cur),acertos=sc_)
            while mel and sc_<len(g) and len(cur)>1 and _tm.time()-_t0<240:
                mel=False
                for ly in sorted(cur,key=lambda k:-len(porl[k])):
                    if _tm.time()-_t0>240:break
                    if PAREDE.search(ly):continue
                    tent=[k for k in cur if k!=ly];s2=pontua(tent,sc_)
                    if s2>sc_:ev('camada_removida',grupo=_gi,camada=ly,acertos=s2,antes=sc_);cur,sc_,mel=tent,s2,True;break
            if melhor is None or sc_>melhor[0]:melhor=(sc_,cur)
        camadas=melhor[1];_cam_prev=list(camadas);ev('camadas',grupo=_gi,rotulos=len(g),escolhidas=camadas,acertos=melhor[0],seg=round(_tm.time()-_t0,1),estourou=_tm.time()-_t0>240)
        print('grupo',len(g),'camadas',camadas,'acertos<=3%',melhor[0],file=_s.stderr)
        _pi=len(plantas);plantas.append(dict(camadas=camadas,paredes=[[round(a_,2),round(b_,2),round(c_,2),round(d_,2)] for l in [l for ly in camadas for l in porl.get(ly,[])][:9000] for (a_,b_),(c_,d_) in [(l.coords[0],l.coords[-1])]],caixa=[round(v,1) for v in B.bounds]))
        _log('camadas escolhidas, montando faces');FS={0:facas(camadas),0.12:facas(camadas,0.12),0.45:facas(camadas,0.45)}
        F=FS[0]
        from shapely.strtree import STRtree as _STR
        _TR={k:_STR(v) for k,v in FS.items()}
        _log('faces',{k:len(v) for k,v in FS.items()});_r0=len(res);ev('faces',grupo=_gi,**{('vao_%d'%int(k*100)):len(v) for k,v in FS.items()})
        for i in g:
            s=S[i];sc=s['a']/(esc*esc);_log('sala',s['n'][:20],s['a'])
            outras=[(S[j]['x'],S[j]['y']) for j in g if j!=i]
            cand=[]
            for tm,Fs in FS.items():
                tt=tm/esc
                for pt in ptsd(s)[:7]:
                    for z in [Fs[int(j)] for j in _TR[tm].query(Point(pt))]:
                        if z.contains(Point(pt)):
                            zz=preench(z,outras) if not tm else z
                            a_=(zz.buffer(tt).area if tm else zz.area)*esc*esc
                            cand.append((a_,'face' if not tm else f'face (vão {int(tm*100)} cm)',(z.buffer(tt).length if tm else z.length)*esc,(zz.buffer(tt) if tm else zz)))
            _log(' cand',len(cand));c=None;bs=melhor_sala(F,i,g);_log(' melhor_sala',bs and bs[3])
            if bs and bs[3]=='comp':
                for pt in ptsd(s):
                    c=compor(F,pt,sc,outras,[])
                    if c:break
            _log(' compor',bool(c));bc=min(cand,key=lambda z:abs(z[0]-s['a'])) if cand else None;face=bc[0] if bc else None;perim=bc[2] if bc else None
            ab=None
            if face is None or abs(face-s['a'])/s['a']>0.08:
                from shapely.geometry import Polygon as _Pg
                for pt in ptsd(s)[:5]:
                    for z in _dentro(F,pt):
                        if not z.contains(Point(pt)):continue
                        zz=_Pg(z.exterior)
                        dentro=[j for j in g if zz.contains(Point(S[j]['x'],S[j]['y']-0.2/esc)) or zz.contains(Point(S[j]['x'],S[j]['y']))]
                        if len(dentro)>=2:
                            soma=sum(S[j]['a'] for j in dentro);dev=(zz.area*esc*esc-soma)/soma
                            if abs(dev)<=0.05 and (ab is None or abs(dev)<abs(ab['dev'])):ab=dict(dev=round(dev,3),area=round(zz.area*esc*esc,2),soma=round(soma,2),com=[S[j]['n'][:20] for j in dentro])
            face0=None
            _geo=None
            if bc is not None:_geo=[(abs(bc[0]-s['a']),bc[3])]
            if c:_geo=(_geo or [])+[(abs(c['area']*esc*esc-s['a']),c['geom'])]
            _geo=min(_geo,key=lambda t:t[0])[1] if _geo else None
            if _geo is None and bs:_geo=bs
            _ops=[('face',face),('composição',c['area']*esc*esc if c else None)]
            _ok=[(o,v,abs(v-s['a'])/s['a']) for o,v in _ops if v]
            _bo=min(_ok,key=lambda t:t[2]) if _ok else None
            ev('comodo',grupo=_gi,nome=s['n'][:30],declarada=s['a'],candidatos=len(cand),face=round(face,2) if face else None,composicao=round(c['area']*esc*esc,2) if c else None,
               escolha=_bo[0] if _bo else None,erro=round(_bo[2],3) if _bo else None,aberto=bool(ab),
               estado='ok' if _bo and _bo[2]<=0.03 else 'revisar' if _bo and _bo[2]<=0.08 else 'não fecha')
            res.append(dict(n=s['n'],a=s['a'],per=round(perim,2) if perim else None,face=round(face,2) if face else None,comp=round(c['area']*esc*esc,2) if c else None,aberto=ab,x=round(s['x'],2),y=round(s['y'],2),pl=_pi,poly=_poly(_geo)))
        # delimitação por evidência para quem a planta não fecha
        try:
            from delimitar import delimitar
            from shapely.geometry import Polygon as _PG
            def _e(r):
                v=[x for x in (r.get('face'),r.get('comp')) if x]
                return min((abs(x-r['a'])/r['a'] for x in v),default=9)
            ruins=[k for k in range(_r0,len(res)) if _e(res[k])>0.08]
            _log('delimitar',len(ruins))
            if ruins:
                import time as _t2;_t1=_t2.time()
                paredes_=[l for ly in camadas if not re.search(r'eixo|paisag|cota|text|hach|veg|arvor',ly,re.I) for l in porl.get(ly,[])][:9000] or [l for ly in camadas for l in porl.get(ly,[])][:9000]
                dd=1.2/esc
                _log(' env início',len(paredes_));env='grade'
                fech=[_PG(res[k]['poly'][0]) for k in range(_r0,len(res)) if k not in ruins and res[k].get('poly') and len(res[k]['poly'][0])>=3]
                fech=[z for z in fech if sum(z.contains(Point(res[j]['x'],res[j]['y'])) for j in range(_r0,len(res)))<=1]
                qs=[dict(i=k,pts=ptsd(S[g[k-_r0]])[:3],a=S[g[k-_r0]]['a']) for k in ruins]
                _log(' env pronto');dl=delimitar(qs,paredes_,fech,env,esc)
                # 2ª passada: ambiente encaixotado (contorno todo em linha, área bem abaixo da escrita) indica linha
                # interna tratada como parede (degrau, bancada, eixo). Refaz só com parede de face dupla.
                cx_=[q for q in qs if q['i'] in dl and dl[q['i']]['conf']>=0.9 and dl[q['i']]['atingido']<0.8]
                _log(' delimitado',len(dl));
                if cx_:
                    from delimitar import classificar_linhas
                    rot_=classificar_linhas(paredes_,esc);W_=[l for l,r_ in zip(paredes_,rot_) if r_=='parede']
                    outros_=[v['poly'] for k,v in dl.items() if k not in {q['i'] for q in cx_}]
                    dl2=delimitar(cx_,W_,fech+outros_,env,esc)
                    for k,v in dl2.items():
                        if v['atingido']>dl[k]['atingido']:v['passada']='só parede dupla';dl[k]=v
                for k,v in dl.items():
                    g_=v['poly'];gs_=list(g_.geoms) if hasattr(g_,'geoms') else [g_]
                    res[k]['poly']=[[[round(x,2),round(y,2)] for x,y in q.exterior.coords] for q in gs_ if hasattr(q,'exterior')]
                    ev('delimitacao',grupo=_gi,nome=res[k]['n'][:30],confianca=v['conf'],atingido=v['atingido'],passada=v.get('passada') or '1ª')
                    res[k]['inf']=dict(conf=v['conf'],atingido=v['atingido'],area=float(v['area']),passada=v.get('passada'))
                print('delimitar',len(ruins),'quartos em',round(_t2.time()-_t1,1),'s',file=_s.stderr)
        except Exception as _ex:
            print('delimitar falhou',repr(_ex),file=_s.stderr);ev('erro',grupo=_gi,onde='delimitação',msg=repr(_ex)[:200])
    # repetições: mesmo nome e mesma área escrita em vários lugares (cópias da planta, unidades iguais):
    # vale a instância que melhor fecha; as outras ficam marcadas como repetição e não entram na conta
    def _err(r):
        v=[x for x in (r.get('face'),r.get('comp')) if x]
        return min((abs(x-r['a'])/r['a'] for x in v),default=9)
    _g={}
    for r in res:_g.setdefault((r['n'].strip().upper(),round(r['a'],2)),[]).append(r)
    for _k,_l in _g.items():
        if len(_l)>1:
            _b=min(_l,key=_err)
            for r in _l:
                if r is not _b:r['repeticao']=True
            _b['instancias']=len(_l);ev('repeticao',nome=_k[0][:30],copias=len(_l))
    _e=[_err(r) for r in res if not r.get('repeticao')]
    ev('fim',comodos=len(_e),ok=sum(x<=0.03 for x in _e),revisar=sum(0.03<x<=0.08 for x in _e),nao_fecha=sum(x>0.08 for x in _e),inferidos=sum(1 for r in res if r.get('inf') and not r.get('repeticao')))
    return dict(arq=path,esc=esc,rotulos=len(S),res=res,notas=notas,plantas=plantas,eventos=EV)
if __name__=='__main__':
    try:r=avaliar(sys.argv[1])
    except Exception as _x:
        import traceback;ev('erro',onde='geral',msg=traceback.format_exc()[-600:]);r=dict(arq=sys.argv[1],erro=repr(_x),eventos=EV)
    print(json.dumps(r,ensure_ascii=False))
