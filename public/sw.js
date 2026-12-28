// Recebe os avisos no celular. Não guarda páginas: promoção e cupom precisam estar sempre atualizados.

const PADRAO = {
  titulo: "Novidades no clube",
  texto: "Veja as promoções das suas lojas favoritas.",
  endereco: "/clube/favoritos",
};

// O aviso chega vazio. O site diz o que mostrar, e só para quem está com a conta aberta.
async function buscarAviso() {
  try {
    const assinatura = await self.registration.pushManager.getSubscription();
    const resposta = await fetch("/api/aviso", {
      method: "POST",
      body: assinatura?.endpoint ?? "",
      signal: AbortSignal.timeout(8000),
    });
    return resposta.ok ? await resposta.json() : PADRAO;
  } catch {
    return PADRAO; // o navegador exige mostrar algo, mesmo sem conexão
  }
}

self.addEventListener("push", (evento) => {
  evento.waitUntil(
    buscarAviso().then(({ titulo, texto, endereco }) =>
      self.registration.showNotification(titulo, {
        body: texto,
        icon: "/icones/nexo-icone-192.png",
        badge: "/icones/nexo-selo-96.png",
        lang: "pt-BR",
        tag: "novidades", // o novo substitui o anterior, em vez de empilhar
        data: endereco,
      }),
    ),
  );
});

self.addEventListener("notificationclick", (evento) => {
  evento.notification.close();
  evento.waitUntil(self.clients.openWindow(evento.notification.data));
});
