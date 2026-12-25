# Projecao Vantae, 36 meses. Todas as entradas sao SUPOSICOES.
PRECO=4.00; ATIVOS=.25; GASTO=120; COM=.015   # R$/vida; % vidas que compram/mes; R$/comprador; comissao liquida
VAR=.50; IMP=.14; VENDA=.08                   # custo/vida; tributos; comissao de vendas
V={6:2000,12:15000,24:80000,36:200000}        # vidas; piloto gratis ate o mes 6
F=[(3,60),(6,90),(12,130),(18,200),(24,270),(30,340),(36,420)] # equipe+fixos R$ mil/mes
def vidas(m):
    if m<4: return 0
    p=[(3,0)]+sorted(V.items())
    for (a,x),(b,y) in zip(p,p[1:]):
        if a<m<=b: return x+(y-x)*(m-a)/(b-a)
def run(kv,kf,preco=PRECO):
    cx=mn=0;eq=None;A=[[0,0,0]for _ in range(3)];q=[]
    for m in range(1,37):
        v=vidas(m)*kv; ass=v*preco if m>6 else 0; com=v*ATIVOS*GASTO*COM if m>6 else 0
        r=ass+com; c=next(f for l,f in F if m<=l)*1000*kf+v*VAR+r*(IMP+VENDA)
        cx+=r-c; mn=min(mn,cx); eq=(eq or m) if r>=c else None
        a=A[(m-1)//12];a[0]+=ass;a[1]+=com;a[2]+=c
        if m%3==0:q.append((m,round(cx/1e3)))
    return A,mn,eq,cx,vidas(36)*kv,q
for n,k in dict(conservador=(.5,.8),base=(1,1),otimista=(1.5,1.15),base_preco3=(1,1,3),base_preco2=(1,1,2)).items():
    A,mn,eq,cx,v,q=run(*k)
    print(n,'vidas',v,'min caixa',round(mn/1e3),'equilibrio',eq,'acum36',round(cx/1e3))
    for i,a in enumerate(A):print('  ano',i+1,'assin/com/custo/result mil',*[round(x/1e3)for x in a],round((a[0]+a[1]-a[2])/1e3))
    print('  ',q)
