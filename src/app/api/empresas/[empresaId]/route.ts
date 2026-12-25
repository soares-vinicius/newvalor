import { rota } from "@/acesso/rota";
import { buscarEmpresa } from "@/empresas/buscar-empresa";

export const GET = rota<{ empresaId: string }>(["rh", "colaborador"], ({ banco, parametros }) =>
  buscarEmpresa(banco, parametros.empresaId),
);
