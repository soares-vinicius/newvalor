import { TAMANHO_MAXIMO } from "@/colaboradores/limites";
import { receberDaFolha } from "@/colaboradores/importar";
import { reconhecerFolha } from "@/folha/ligacao";

const responder = (status: number, corpo: object) =>
  Response.json(corpo, { status, headers: { "Cache-Control": "no-store" } });

/** Para de ler assim que passa do limite, em vez de guardar tudo na memória. */
async function lerCorpo(pedido: Request): Promise<Uint8Array | null> {
  const partes: Uint8Array[] = [];
  let tamanho = 0;
  for await (const parte of pedido.body ?? []) {
    tamanho += parte.length;
    if (tamanho > TAMANHO_MAXIMO) return null;
    partes.push(parte);
  }
  return Buffer.concat(partes);
}

/**
 * O sistema de folha envia o CSV no corpo, com a chave da empresa. Não usa rota(): quem pede é um sistema, sem sessão.
 * A empresa vem só da chave. Com ?conferir=1, responde o que aconteceria e não grava nada.
 */
export async function POST(pedido: Request): Promise<Response> {
  const contexto = await reconhecerFolha(pedido.headers.get("authorization"));
  if (!contexto) return responder(401, { erro: "A chave não vale. Peça a atual ao RH." });
  const bytes = await lerCorpo(pedido);
  if (!bytes) return responder(413, { erro: "O arquivo passa de 900 KB. Divida a lista em partes menores." });
  const soConferir = new URL(pedido.url).searchParams.get("conferir") === "1";
  const resultado = await receberDaFolha(contexto, bytes, soConferir);
  if (!resultado.ok) return responder(resultado.tentarDeNovo ? 409 : 422, { erro: resultado.motivo });
  return responder(200, { gravado: !soConferir, ...resultado.resumo });
}
