"use client";

import { sair } from "@/app/entrar/acoes";

/** Quem sai para de receber avisos neste aparelho, que pode ser de outra pessoa depois. */
function pararAvisos() {
  navigator.serviceWorker
    ?.getRegistration()
    .then((registro) => registro?.pushManager?.getSubscription())
    .then((assinatura) => assinatura?.unsubscribe())
    .catch(() => {});
}

export function Sair({ className }: { className?: string }) {
  return (
    <form action={sair} onSubmit={pararAvisos}>
      <button className={className}>Sair</button>
    </form>
  );
}
