import Link from "next/link";

export default function PromocaoIndisponivel() {
  return (
    <main className="mensagem">
      <h1>Esta promoção não está disponível</h1>
      <p>Ela pode ter vencido, esgotado ou deixado de ser pública.</p>
      <Link href="/">Conhecer o clube</Link>
    </main>
  );
}
