/** "/promocao/15-no-almoco-<id>": o nome ajuda quem lê e os buscadores; quem identifica a promoção é o final. */
export function enderecoPublico({ id, titulo }: { id: string; titulo: string }): string {
  const nome = titulo
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 60)
    .replace(/^-|-$/g, "");
  return `/promocao/${nome ? `${nome}-` : ""}${id}`;
}

/** O id no fim do endereço, ou null. */
export function idDoEndereco(endereco: string): string | null {
  return endereco.match(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/)?.[0] ?? null;
}
