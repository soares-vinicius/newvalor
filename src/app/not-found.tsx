import Link from "next/link";

export default function NaoEncontrada() {
  return (
    <main className="mensagem">
      <h1>Não encontramos esta página</h1>
      <Link href="/">Voltar ao início</Link>
    </main>
  );
}
