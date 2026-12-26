#!/usr/bin/env bash
# Prova as regras do esquema num banco descartável, com dados fictícios.
# Uso: PGHOST=... PGUSER=... ./banco/testar-regras.sh  (o usuário precisa poder criar banco e papéis)
set -euo pipefail
cd "$(dirname "$0")"
BANCO="vantae_teste_$$"; TMP=$(mktemp -d); FALHAS=0
limpar() {
  psql -qd postgres -c "DROP DATABASE IF EXISTS $BANCO WITH (FORCE)" >/dev/null
  psql -qd postgres -c "DROP ROLE IF EXISTS vantae_app, vantae_loja, vantae_admin, vantae_parceiro, vantae_entrada" >/dev/null
  rm -rf "$TMP"
}
if [ -n "$(psql -Atqd postgres -c "SELECT 1 FROM pg_roles WHERE rolname LIKE 'vantae\_%' LIMIT 1")" ]; then
  echo "Este servidor já tem papéis vantae_*. Use um servidor descartável." >&2; exit 2
fi
trap limpar EXIT
createdb "$BANCO"
q() { psql -XAtq -v ON_ERROR_STOP=1 -d "$BANCO" "$@"; }
q -f esquema.sql

A=aaaaaaaa-0000-0000-0000-000000000001; B=bbbbbbbb-0000-0000-0000-000000000001
PA=aaaaaaaa-0000-0000-0000-000000000002; PB=bbbbbbbb-0000-0000-0000-000000000002
M=cccccccc-0000-0000-0000-000000000001; L=cccccccc-0000-0000-0000-000000000002
L2=cccccccc-0000-0000-0000-000000000003
O=dddddddd-0000-0000-0000-000000000001; O2=dddddddd-0000-0000-0000-000000000002
q <<SQL
INSERT INTO empresa (id, nome, cnpj) VALUES ('$A','Empresa Aurora','TESTEAURORA100'), ('$B','Empresa Brisa','TESTEBRISA0100');
INSERT INTO colaborador (id, empresa_id, email, cpf_hmac, situacao, termos_aceitos_em, termos_versao) VALUES
 ('$PA','$A','ana@aurora.example','\x01','ativo',now(),'teste'), ('$PB','$B','bia@brisa.example','\x02','ativo',now(),'teste');
INSERT INTO colaborador (empresa_id, email, cpf_hmac, situacao, termos_aceitos_em, termos_versao)
 SELECT '$B', 'p'||n||'@brisa.example', decode(lpad(to_hex(n),8,'0'),'hex'), 'ativo', now(), 'teste' FROM generate_series(1000,1019) n;
INSERT INTO marca VALUES ('$M','Mercado Exemplo');
INSERT INTO loja VALUES ('$L','$M','Centro','Cidade Exemplo','x'), ('$L2','$M','Norte','Cidade Exemplo','y');
INSERT INTO oferta (id, marca_id, titulo, categoria, desconto_percent, inicio, fim, limite_total, limite_por_pessoa, situacao) VALUES
 ('$O','$M','10% na compra','mercado',10,now()-interval '1 day',now()+interval '30 days',1000,1,'publicada'),
 ('$O2','$M','Só 5 cupons','mercado',10,now()-interval '1 day',now()+interval '30 days',5,1,'publicada');
INSERT INTO oferta_loja VALUES ('$O','$L','$M'), ('$O2','$L','$M');
INSERT INTO relatorio_mensal VALUES ('$A','2026-12-01','mercado',12,20,50000), ('$B','2026-12-01','mercado',15,30,70000);
SQL

# como PAPEL EMPRESA COLABORADOR SQL: roda numa transação com o contexto da pessoa
como() { q -c "BEGIN; SET LOCAL ROLE vantae_app; SELECT set_config('app.papel','$1',true), set_config('app.empresa_id','$2',true), set_config('app.colaborador_id','$3',true), set_config('app.usuario_id','${3:-$2}',true); $4; COMMIT" 2>&1 | grep -v '^\(colaborador\|rh\)|' || true; }
loja() { q -c "BEGIN; SET LOCAL ROLE vantae_loja; $1; COMMIT" 2>&1 || true; }
confere() { # descrição, trecho esperado, obtido
  if [[ "$3" == *"$2"* ]]; then echo "ok     $1"; else echo "FALHOU $1 (esperado '$2', obtido '$3')"; FALHAS=$((FALHAS+1)); fi; }
igual() { if [ "$2" = "$3" ]; then echo "ok     $1"; else echo "FALHOU $1 (esperado '$2', obtido '$3')"; FALHAS=$((FALHAS+1)); fi; }

igual "sem contexto, nenhuma linha aparece" 0 "$(q -c "SET ROLE vantae_app; SELECT count(*) FROM colaborador")"
igual "RH da empresa A não vê pessoas da empresa B" 0 "$(como rh $A '' "SELECT count(*) FROM colaborador WHERE empresa_id='$B'")"
confere "RH da empresa A não grava pessoa na empresa B" "row-level security" "$(como rh $A '' "INSERT INTO colaborador (empresa_id,email,cpf_hmac) VALUES ('$B','x@x.example','\x09')")"
igual "RH lê o relatório só da própria empresa" "12" "$(como rh $A '' "SELECT pessoas FROM relatorio_mensal")"
confere "o banco recusa grupo com menos de 10 pessoas" "relatorio_mensal_pessoas_check" "$(q -c "INSERT INTO relatorio_mensal VALUES ('$A','2026-12-01','casa',9,9,1)" 2>&1 || true)"
confere "o banco recusa adesão em que faltam menos de 10 pessoas" "adesao_mensal_check" "$(q -c "INSERT INTO adesao_mensal VALUES ('$A','2026-12-01',120,118)" 2>&1 || true)"

for i in $(seq 20); do como colaborador $A $PA "SELECT (gerar_cupom('$O')).codigo" >"$TMP/g$i" & done; wait
igual "20 cliques simultâneos geram 1 cupom" 1 "$(q -c "SELECT count(*) FROM cupom WHERE oferta_id='$O'")"
COD=$(q -c "SELECT codigo FROM cupom WHERE oferta_id='$O'")
igual "os 20 cliques recebem o mesmo código" "20 $COD" "$(cat "$TMP"/g* | sort | uniq -c | sed 's/^ *//')"
igual "RH não lê cupom nem da própria empresa" 0 "$(como rh $A '' "SELECT count(*) FROM cupom")"
igual "colega de outra empresa não lê o cupom" 0 "$(como colaborador $B $PB "SELECT count(*) FROM cupom")"

i=0; for p in $(q -c "SELECT id FROM colaborador WHERE email LIKE 'p%'"); do i=$((i+1)); como colaborador $B "$p" "SELECT (gerar_cupom('$O2')).codigo" >"$TMP/e$i" & done; wait
igual "20 pessoas disputam 5 cupons e saem 5" 5 "$(q -c "SELECT count(*) FROM cupom WHERE oferta_id='$O2'")"

confere "loja fora da oferta é recusada" "loja_nao_participa" "$(loja "SELECT usar_cupom('$COD','$L2',10000)")"
for i in $(seq 20); do loja "SELECT usar_cupom('$COD','$L',10000)" >"$TMP/u$i" & done; wait
igual "20 usos simultâneos: 1 aceito" 1 "$(grep -lx 1000 "$TMP"/u* | wc -l)"
igual "20 usos simultâneos: 19 recusados como já usado" 19 "$(grep -l cupom_usado "$TMP"/u* | wc -l)"
confere "limite por pessoa é respeitado" "limite_por_pessoa" "$(como colaborador $A $PA "SELECT gerar_cupom('$O')")"
confere "a loja não descobre de quem é o cupom" "permission denied" "$(loja "SELECT colaborador_id FROM cupom")"

COD2=$(como colaborador $B $PB "SELECT (gerar_cupom('$O')).codigo")
como rh $B '' "UPDATE colaborador SET situacao='desligado' WHERE id='$PB'" >/dev/null
igual "desligar cancela o cupom em aberto" cancelado "$(q -c "SELECT situacao FROM cupom WHERE codigo='$COD2'")"
confere "cupom de pessoa desligada é recusado" "cupom_cancelado" "$(loja "SELECT usar_cupom('$COD2','$L',10000)")"
confere "pessoa desligada não gera cupom" "colaborador_sem_acesso" "$(como colaborador $B $PB "SELECT gerar_cupom('$O')")"

COD3=$(q -c "SELECT codigo FROM cupom WHERE oferta_id='$O2' LIMIT 1")
q -c "UPDATE cupom SET expira_em=now()-interval '1 second' WHERE codigo='$COD3'"
confere "cupom vencido é recusado" "cupom_vencido" "$(loja "SELECT usar_cupom('$COD3','$L',10000)")"
confere "código desconhecido é recusado" "cupom_inexistente" "$(loja "SELECT usar_cupom('NAOEXISTE','$L',10000)")"

q -c "UPDATE oferta SET limite_total=50, limite_por_pessoa=5"
COD4=$(como colaborador $A $PA "SELECT (gerar_cupom('$O')).codigo")
q -c "UPDATE marca SET situacao='inativa'"
igual "marca inativa some para o colaborador" 0 "$(como colaborador $A $PA "SELECT count(*) FROM oferta")"
confere "marca inativa não gera cupom" "oferta_indisponivel" "$(como colaborador $A $PA "SELECT gerar_cupom('$O')")"
igual "cupom gerado antes continua valendo" 1000 "$(loja "SELECT usar_cupom('$COD4','$L',10000)")"

[ "$FALHAS" = 0 ] && echo "Todas as regras passaram." || { echo "$FALHAS regra(s) falharam."; exit 1; }
