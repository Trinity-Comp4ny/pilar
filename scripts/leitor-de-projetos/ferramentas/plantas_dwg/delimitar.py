"""Delimitação por evidência: onde a planta não fecha (sala aberta, vão sem parede), cada ambiente
cresce a partir do rótulo pelo espaço livre, parado pelas paredes desenhadas e pelos vizinhos já fechados,
até somar a área escrita pelo arquiteto. O resultado é inferido: mostra a confiança (quanto do contorno
encosta em parede) e nunca entra como medida."""
import heapq,math
import numpy as np
from shapely.geometry import Point,box,MultiPoint
from shapely.ops import unary_union
from shapely import prepared
def delimitar(quartos,paredes,fechados,envelope,esc,passo_m=0.15,max_cel=1_400_000):
    """quartos: [{'i':int,'pts':[(x,y)...],'a':m2}] ; paredes: lista de LineString (unidades do desenho);
    fechados: polígonos já fechados e confiáveis; envelope: polígono da casca. Devolve {i:{poly,conf,...}}"""
    grade=isinstance(envelope,str)
    if not quartos or envelope is None or (not grade and envelope.is_empty):return {}
    h=passo_m/esc
    if grade:
        _cs=[np.asarray(l.coords) for l in paredes if len(l.coords)>=2]
        if not _cs:return {}
        cc=np.concatenate(_cs);m_=1.5/esc
        x0,y0=cc.min(0)-m_;x1,y1=cc.max(0)+m_
    else:x0,y0,x1,y1=envelope.bounds
    nx=int((x1-x0)/h)+3;ny=int((y1-y0)/h)+3
    while nx*ny>max_cel:h*=1.3;nx=int((x1-x0)/h)+3;ny=int((y1-y0)/h)+3
    cel_m2=(h*esc)**2
    # máscara livre: dentro do envelope, fora de parede e de ambiente fechado
    from shapely import vectorized as _v
    xs=x0+(np.arange(nx)+0.5)*h;ys=y0+(np.arange(ny)+0.5)*h
    XX,YY=np.meshgrid(xs,ys)
    if grade:dentro=None
    else:
        try:dentro=_v.contains(envelope,XX,YY)
        except Exception:
            import shapely;dentro=shapely.contains_xy(envelope,XX,YY)
    bloq=np.zeros((ny,nx),bool)
    for z in fechados:
        try:bloq|=_v.contains(z.buffer(-h*0.6),XX,YY)
        except Exception:import shapely;bloq|=shapely.contains_xy(z.buffer(-h*0.6),XX,YY)
    # paredes viram células bloqueadas (1 célula de espessura)
    for l in paredes:
        c=np.asarray(l.coords)
        if len(c)<2:continue
        for a_,b_ in zip(c[:-1],c[1:]):
            n=int(max(2,min(20000,np.hypot(*(b_-a_))/(h*0.5))))
            t=np.linspace(0,1,n+1)
            ix=((a_[0]+(b_[0]-a_[0])*t-x0)/h).astype(int);iy=((a_[1]+(b_[1]-a_[1])*t-y0)/h).astype(int)
            m=(ix>=0)&(ix<nx)&(iy>=0)&(iy<ny);bloq[iy[m],ix[m]]=True
    if dentro is None:
        # casca em grade: engorda as paredes 1,2 m, preenche o miolo, emagrece 0,9 (mesma regra do polígono)
        from scipy import ndimage as nd
        r=max(1,int(round(1.2/(h*esc))));st=nd.generate_binary_structure(2,1)
        d=nd.binary_dilation(bloq,st,iterations=r);d=nd.binary_fill_holes(d)
        dentro=nd.binary_erosion(d,st,iterations=max(1,int(r*0.9)),border_value=0)|bloq
    livre=dentro&~bloq
    dono=-np.ones((ny,nx),int);cont=[0]*len(quartos);orc=[max(1,int(q['a']/cel_m2)) for q in quartos]
    pq=[]
    for k,q in enumerate(quartos):
        for (px,py) in q['pts'][:3]:
            ix=int((px-x0)/h);iy=int((py-y0)/h)
            # semente cai em parede ou fora? procura a célula livre mais próxima (até 4 células)
            achou=None
            for r in range(0,5):
                for dy in range(-r,r+1):
                    for dx in range(-r,r+1):
                        jx,jy=ix+dx,iy+dy
                        if 0<=jx<nx and 0<=jy<ny and livre[jy,jx]:achou=(jx,jy);break
                    if achou:break
                if achou:break
            if achou:heapq.heappush(pq,(0.0,k,achou[0],achou[1]));break
    vis=np.zeros((ny,nx),bool)
    while pq:
        d,k,ix,iy=heapq.heappop(pq)
        if vis[iy,ix]:continue
        if cont[k]>=orc[k]:continue
        vis[iy,ix]=True;dono[iy,ix]=k;cont[k]+=1
        for dx,dy,w in ((1,0,1),(-1,0,1),(0,1,1),(0,-1,1)):
            jx,jy=ix+dx,iy+dy
            if 0<=jx<nx and 0<=jy<ny and livre[jy,jx] and not vis[jy,jx]:
                # custo pelo número de células já tomadas: ambientes pequenos terminam cedo e não drenam o espaço dos grandes
                heapq.heappush(pq,(d+w,k,jx,jy))
    out={}
    for k,q in enumerate(quartos):
        m=(dono==k)
        if m.sum()<3:continue
        ys_,xs_=np.nonzero(m)
        # contorno: uniao de células, depois suaviza
        bx=[box(x0+a*h,y0+b*h,x0+(a+1)*h,y0+(b+1)*h) for a,b in zip(xs_,ys_)]
        g=unary_union(bx).buffer(h*0.6).buffer(-h*0.6)
        if g.is_empty:continue
        g=g.simplify(h*0.4)
        # confiança: parte do contorno encostada em parede ou em vizinho fechado
        bord=g.boundary;Lb=bord.length or 1
        enc=unary_union([l.buffer(h*1.6) for l in paredes if l.distance(g)<h*2]+[z.buffer(h*1.6) for z in fechados if z.distance(g)<h*2])
        pp=bord.intersection(enc).length/Lb if not enc.is_empty else 0
        atingiu=cont[k]/orc[k]
        out[q['i']]=dict(poly=g,conf=round(pp,2),atingido=round(atingiu,2),area=round(m.sum()*cel_m2,2))
    return out

def classificar_linhas(linhas,esc):
    """Separa o que é parede do que é linha interna, só pela geometria do desenho:
    parede = linha com uma paralela a 6-45 cm que a acompanha (as duas faces da alvenaria);
    degrau = linha com 3 ou mais paralelas em espaçamento regular (piso de escada);
    o resto (bancada, louça, eixo, projeção) é linha solta.
    Devolve lista de rótulos 'parede'|'degrau'|'solta' na ordem das linhas."""
    import math
    from shapely.strtree import STRtree
    n=len(linhas);rot=['solta']*n
    if not n:return rot
    info=[]
    for l in linhas:
        (a,b),(c,d)=l.coords[0],l.coords[-1];L=math.hypot(c-a,d-b)
        ang=math.atan2(d-b,c-a)%math.pi if L>0 else 0
        info.append((a,b,c,d,L,ang))
    tree=STRtree(linhas);lim=1.2/esc
    for i,l in enumerate(linhas):
        a,b,c,d,L,ang=info[i]
        if L*esc<0.25:continue
        ux,uy=(c-a)/L,(d-b)/L
        dist=[];cob=0.0
        for j in tree.query(l.buffer(lim)):
            j=int(j)
            if j==i:continue
            a2,b2,c2,d2,L2,an2=info[j]
            if L2*esc<0.25:continue
            da=abs(ang-an2);da=min(da,math.pi-da)
            if da>0.05:continue
            # distância perpendicular e sobreposição ao longo da linha
            pd=abs((a2-a)*(-uy)+(b2-b)*ux)*esc
            if pd>1.2:continue
            t1=(a2-a)*ux+(b2-b)*uy;t2=(c2-a)*ux+(d2-b)*uy
            ov=min(max(t1,t2),L)-max(min(t1,t2),0)
            if ov<=0.5*min(L,L2):continue
            dist.append(('perto' if 0.04<=pd<=0.45 else 'longe',pd))
            if 0.04<=pd<=0.45:cob=cob+ov
        perto=sorted({round(p,2) for k,p in dist if k=='perto'})
        todas=sorted({round(p,2) for k,p in dist})
        # escada: muitas paralelas, espaçamento regular de 20 a 35 cm
        grp=[]
        for p in todas:
            if not grp or p-grp[-1]>0.08:grp.append(p)
        if len(grp)>=3:
            gaps=[y-x for x,y in zip(grp,grp[1:])]
            if sum(1 for gp in gaps if 0.18<=gp<=0.36)>=2:rot[i]='degrau';continue
        # a face paralela precisa acompanhar boa parte da linha: linha longa solta (eixo, divisa) com um trecho
        # de parede ao lado não vira parede
        if perto and cob>=0.4*L:rot[i]='parede'
    return rot
