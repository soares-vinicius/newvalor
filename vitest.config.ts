import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const alias = { "@": fileURLToPath(new URL("./src", import.meta.url)) };

export default defineConfig({
  test: {
    projects: [
      { resolve: { alias }, test: { name: "regras", include: ["src/**/*.test.ts"] } },
      {
        resolve: { alias },
        test: {
          name: "banco",
          include: ["testes/banco/**/*.test.ts"],
          globalSetup: "testes/banco/preparar-banco.ts",
          fileParallelism: false,
        },
      },
    ],
  },
});
