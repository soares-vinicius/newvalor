import type { NextConfig } from "next";

const configuracao: NextConfig = {
  // Em desenvolvimento, o Next escreveria no terminal o que a pessoa digitou, inclusive CPF e código de entrada.
  logging: { serverFunctions: false },
  // As regras do projeto para agentes ficam no CLAUDE.md; sem isto, o "next dev" cria um AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default configuracao;
