// Fecha um mês do relatório do RH. Sem argumento, fecha o anterior ao de hoje em São Paulo.
// Uso: npm run relatorio:fechar -- 2026-12
import pg from "pg";

const { BANCO_URL_ADMIN } = process.env;
const pedido = process.argv[2];
if (!BANCO_URL_ADMIN || (pedido && !/^\d{4}-(0[1-9]|1[0-2])$/.test(pedido))) {
  console.error("Defina BANCO_URL_ADMIN e, se quiser, informe o mês assim: 2026-12");
  process.exit(1);
}
const banco = new pg.Client({ connectionString: BANCO_URL_ADMIN });
await banco.connect();
try {
  const { rows } = await banco.query(
    `SELECT to_char(mes, 'YYYY-MM') AS mes, fechar_mes(mes) AS fechou
       FROM (SELECT coalesce($1::date, (date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo') - interval '1 month')::date) AS mes) m`,
    [pedido ? `${pedido}-01` : null],
  );
  console.log(rows[0].fechou ? `Mês ${rows[0].mes} fechado.` : `O mês ${rows[0].mes} já estava fechado. Nada mudou.`);
} catch (erro) {
  const mensagem = /** @type {Error} */ (erro).message;
  console.error(mensagem === "mes_aberto" ? "Este mês ainda não terminou." : `Falha ao fechar o mês: ${mensagem}`);
  process.exitCode = 1;
} finally {
  await banco.end();
}
