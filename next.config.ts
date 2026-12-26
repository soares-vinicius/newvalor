import type { NextConfig } from "next";

const configuracao: NextConfig = {
  // Em desenvolvimento, o Next escreveria no terminal o que a pessoa digitou, inclusive CPF e código de entrada.
  logging: { serverFunctions: false },
  // As regras do projeto para agentes ficam no CLAUDE.md; sem isto, o "next dev" cria um AGENTS.md.
  agentRules: false,
  poweredByHeader: false,
  // frame-ancestors e X-Frame-Options impedem que outro site mostre o nosso em uma moldura e engane quem toca em "Autorizar".
  // Não limita form-action: depois de "Autorizar", o navegador precisa ir para o site do assistente.
  headers: async () => [
    {
      source: "/:caminho*",
      headers: [
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'none'; object-src 'none'" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
      ],
    },
  ],
  experimental: { agentUpgrade: false },
};

export default configuracao;
