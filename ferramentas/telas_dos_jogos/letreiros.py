"""O letreiro de cada simulador kids: a marca do jogo (titulo.png do repositorio dele), o logotipo da casa e dois veiculos do proprio jogo, na cor da maquina."""
import os, sys
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
G, S = sys.argv[1].rstrip('/') + '/', sys.argv[2]  # a pasta dos quatro repositorios e a de saida
os.makedirs(S, exist_ok=True)
W,H=960,614
J={ # maquina: repo, cor de cima, cor de baixo, faixa1, faixa2, enfeite, tamanho do titulo, veiculos
 'aviao':('air-beta','#ffd21c','#f0a406','#f57114','#ffffff','nuvem',.93,('0_0','1_1')),
 'carro':('car-beta','#e81420','#a8060f','#15161c','#ffffff','xadrez',.95,('0_0','1_1')),
 'moto':('moto-beta','#3d0f86','#1a0642','#e613c8','#22d6ee','cidade',.94,('0_0','1_1')),
 'lancha':('lancha-beta','#1a63dc','#0a2f86','#22c3dc','#ffffff','onda',.88,('0_0','1_1')),
}
def cor(h): return tuple(int(h[i:i+2],16) for i in (1,3,5))
def aparar(im):
    a=np.array(im)[:,:,3]; ys,xs=np.where(a>40); return im.crop((xs.min(),ys.min(),xs.max()+1,ys.max()+1))
def sem_onda(im):
    # as letras e as bolhas sem a faixa de agua, que e um desenho solto por baixo delas: em cada coluna, sobe da beira de baixo pelos azuis, pela crista branca e pelo contorno escuro
    a=np.array(im).astype(int); H=a.shape[0]
    for x in range(a.shape[1]):
        y=H-1; col=a[:,x]
        branco=lambda p:min(p[:3])>225; escuro=lambda p:p[0]<45 and p[1]<105 and p[2]<150
        while y>0 and not branco(col[y]): y-=1
        while y>0 and not escuro(col[y]): y-=1
        while y>0 and escuro(col[y]) and col[y][3]>170: y-=1
        a[max(0,y-1):,x,3]=0
    lin=np.arange(H)[:,None]; leve=(a[:,:,3]<200)&(lin>205); a[:,:,3]=np.where(leve,0,a[:,:,3]); return Image.fromarray(a.astype('uint8'))
for k,(repo,c1,c2,f1,f2,enf,tt,vs) in J.items():
    e=2; w,h=W*e,H*e; t=np.linspace(0,1,h)[:,None,None]; g=np.repeat(np.array(cor(c1))*(1-t)+np.array(cor(c2))*t,w,axis=1).astype('uint8'); o=Image.fromarray(g,'RGB').convert('RGBA'); d=ImageDraw.Draw(o)
    # as faixas da frente da propria maquina
    def faixa(y0,esp,c,sobe=.42):
        p=[(x,(y0-sobe*np.sin(x/w*np.pi/2)*1.0)*h) for x in range(0,w+20,20)]; d.polygon(p+[(x,y+esp*h) for x,y in reversed(p)],fill=cor(c)+(255,))
    faixa(.62,.13,f1); faixa(.80,.045,f2)
    luz=Image.new('RGBA',(w,h),(0,0,0,0)); ImageDraw.Draw(luz).ellipse((w*.12,h*.18,w*.88,h*.9),fill=(255,255,255,105)); o.alpha_composite(luz.filter(ImageFilter.GaussianBlur(120)))
    if enf=='nuvem':
        f=Image.open(f'{G}{repo}/fundo_0.png').convert('RGBA'); f=aparar(f.crop((0,0,900,512))); f=f.resize((int(w*1.05),int(w*1.05*f.size[1]/f.size[0]))); o.alpha_composite(f,(-20,h-f.size[1]+60) if f.size[1]<h else (0,0))
    if enf=='xadrez':
        q=42
        for i in range(w//q+1):
            for j in range(3): d.rectangle((i*q,h-(j+1)*q,(i+1)*q,h-j*q),fill=(20,20,24,255) if (i+j)%2 else (246,246,250,255))
    if enf=='cidade':
        rng=np.random.default_rng(4); x=0
        while x<w:
            l=int(rng.integers(70,150)); a=int(rng.integers(110,300)); d.rectangle((x,h-a,x+l,h),fill=(16,8,44,255)); 
            for yy in range(h-a+18,h-14,34):
                for xx in range(x+14,x+l-18,30):
                    if rng.random()>.45: d.rectangle((xx,yy,xx+13,yy+16),fill=[(255,226,96,255),(34,214,238,255),(240,60,210,255)][int(rng.integers(3))])
            x+=l+6
    if enf=='onda':
        for n,(yy,c) in enumerate(((.80,'#5fdcf2'),(.86,'#1fb2dc'),(.92,'#0c79bd'))): d.polygon([(x,(yy+.022*np.sin(x/w*2*np.pi*4+n*1.7))*h) for x in range(0,w+12,12)]+[(w,h),(0,h)],fill=cor(c)+(255,))
    def por(im,larg,cx,cy,sombra=10):
        im=im.resize((int(larg),int(larg*im.size[1]/im.size[0])),Image.LANCZOS); p=(int(cx-im.size[0]/2),int(cy-im.size[1]/2))
        if sombra:
            s=Image.new('RGBA',o.size,(0,0,0,0)); m=Image.new('L',o.size,0); m.paste(im.split()[3].point(lambda v:int(v*.55)),(p[0]+sombra//2,p[1]+sombra)); s.putalpha(m.filter(ImageFilter.GaussianBlur(sombra))); o.alpha_composite(s)
        o.alpha_composite(im,(max(0,p[0]),max(0,p[1])))
    for v,cx in zip(vs,(.25,.75)):
        im=aparar(Image.open(f'{G}{repo}/veiculo_{v}.png').convert('RGBA')); por(im,w*{'aviao':.36,'carro':.35,'moto':.235,'lancha':.33}[k],w*cx,h*{'aviao':.80,'carro':.825,'moto':.80,'lancha':.79}[k],0)
    por(aparar(Image.open(f'{G}{repo}/logo.png').convert('RGBA')),w*.215,w*.5,h*.185)
    ti=Image.open(f'{G}{repo}/titulo.png').convert('RGBA'); ti=aparar(sem_onda(ti) if k=='lancha' else ti); por(ti,w*tt,w*.5,h*{'aviao':.475,'carro':.475,'moto':.475,'lancha':.475}[k],16)
    o=o.convert('RGB').resize((W,H),Image.LANCZOS); o.save(f'{S}/letreiro-{k}.png')
o=Image.new('RGB',(W*2,H*2))
for i,k in enumerate(J): o.paste(Image.open(f'{S}/letreiro-{k}.png'),((i%2)*W,(i//2)*H))
o.save(f'{S}/letreiros.png')
