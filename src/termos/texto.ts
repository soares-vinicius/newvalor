import { NOME_PRODUTO } from "@/config/produto";

/**
 * Mude a versão sempre que mudar o texto: ela é gravada junto com o aceite, e todos precisam aceitar de novo.
 * É a data, com um número no fim se o texto mudar duas vezes no mesmo dia. Mude também em banco/exemplo.sql.
 */
export const VERSAO_DOS_TERMOS = "2026-12-28.7";

type Secao = { titulo: string; itens: readonly string[] };

// Cada frase descreve o que o sistema faz hoje. Se o sistema mudar, o texto muda junto.
export const TERMOS: readonly Secao[] = [
  {
    titulo: "O que guardamos",
    itens: [
      "Seu e-mail, enviado pela sua empresa ou escrito por você ao entrar pelo convite dela.",
      "Seu nome, telefone, endereço, foto e CPF, só se você preencher no seu perfil. Você pode mudar ou apagar quando quiser.",
      "Sua matrícula, se a empresa enviar. Ela serve para você entrar.",
      "Sua senha, se o site pedir uma. Guardamos só um código que não permite descobri-la.",
      "Um código criado a partir do seu CPF, para não cadastrar você duas vezes. O número só fica guardado, cifrado, se você o escrever no perfil.",
      "Os cupons que você gera e, quando usa um, a loja, a data e o valor economizado.",
      "Nas promoções de cashback, o saldo de cada uso e quando você o resgatou. É uma simulação: nenhum dinheiro é pago.",
      "Sua resposta sobre o cupom ter funcionado ou não e, se foi recusado, a loja, quando você disser.",
      "As promoções e lojas que você marca como favoritas, e de quais delas quer avisos.",
      "As lojas que você pede para entrar no clube.",
      "Se você convidar familiares, o nome que você dá a cada um e a data do convite.",
      "Se você ligar os avisos no celular, o endereço que o navegador cria para o seu aparelho e a data dos dois últimos avisos.",
      "Quando você entrou e o que fez de importante na conta, como aceitar estes termos, gerar um cupom ou consultar por um assistente de IA.",
    ],
  },
  {
    titulo: "Para que usamos",
    itens: [
      "Confirmar que você faz parte da empresa.",
      "Mostrar seu perfil para você e para o RH da sua empresa, que confere se os dados estão certos. Ele não tem outro uso.",
      "Gerar seus cupons e impedir que alguém use o mesmo cupom duas vezes.",
      "Conferir com a loja os cupons recusados, tirar do ar a promoção que falha e dar outro cupom a quem teve a recusa.",
      "Mostrar seus favoritos e avisar aqui no site quando uma loja favorita publica uma promoção.",
      "Procurar as lojas mais pedidas. Nossa equipe vê quantas pessoas pediram cada uma, sem saber quem pediu.",
      "Avisar no celular, só se você ligar, até duas vezes por semana. O aviso passa pelo serviço do seu navegador, como o do Google ou o da Apple, sem dizer qual é a promoção. Você desliga quando quiser.",
      "Somar o uso de todos e mostrar à empresa o resultado do benefício.",
    ],
  },
  {
    titulo: "O que sua empresa vê",
    itens: [
      "Tudo o que você escreve no perfil: nome, telefone, endereço, foto e o CPF inteiro. Quem vê é o RH, que não pode mudar nada ali.",
      "Se o perfil está preenchido. Por isso, ela percebe que você usa o clube.",
      "Do uso do benefício, só totais do grupo, e só quando há pelo menos 10 pessoas.",
      "Seu e-mail. Se você trocar, ela vê o novo.",
      "Se você entrar pelo login da empresa: que você entrou e quando, no sistema de login dela.",
      "Se você entrou pelo convite: que você entrou e o e-mail que escreveu. O RH pode apagar a conta para você entrar de novo.",
      "Ela não vê se você convidou familiares nem quem são. O que eles usam soma com o seu nos totais, e juntos contam como uma pessoa.",
      "Ela não vê quais ofertas você abriu, o que marcou como favorito, que lojas pediu, se ligou os avisos, quais cupons gerou, quais foram recusados, onde comprou nem seu saldo de cashback.",
    ],
  },
  {
    titulo: "Se você convidar familiares",
    itens: [
      "Cada um tem a própria conta e aceita os próprios termos. Só vale para maiores de 18 anos.",
      "Você vê o nome que deu e se a pessoa já entrou. Não vê o e-mail, o perfil nem os cupons dela, e ela não vê os seus.",
      "Você pode remover a pessoa quando quiser.",
    ],
  },
  {
    titulo: "O que a loja vê",
    itens: [
      "O código do cupom e se ele ainda vale. Seu perfil, seus favoritos, seu e-mail e seu CPF não aparecem.",
      "Se você avisar uma recusa, nossa equipe pode dizer à loja o dia e o lugar. Seu nome não vai junto, e nem a equipe o vê.",
    ],
  },
  {
    titulo: "Se você ligar um assistente de IA",
    itens: [
      "Só acontece se você autorizar. Ele lê as promoções e não vê seu perfil, seu e-mail, seu CPF, seus cupons nem seus favoritos.",
      "O que você escreve no assistente segue as regras de quem o oferece, não as nossas.",
    ],
  },
  {
    titulo: "Se você não aceitar",
    itens: [
      "Você não gera cupons. Nada mais muda, e sua empresa não recebe um aviso.",
      "Você pode voltar e aceitar quando quiser.",
    ],
  },
  {
    titulo: "Se você sair da empresa",
    itens: [
      `Seu acesso à ${NOME_PRODUTO} termina, e os cupons não usados são cancelados. Você também deixa de ver o saldo de cashback, que é fictício.`,
      "O que você escreveu no perfil, seus favoritos, seus pedidos de loja e os avisos no celular são apagados.",
      "Os familiares que você convidou perdem o acesso na mesma hora.",
    ],
  },
];

const doFuncionario = (titulo: string): Secao => TERMOS.find((secao) => secao.titulo === titulo)!;

/** O que muda para quem entrou pelo convite de um funcionário. As partes iguais vêm do texto acima. */
export const TERMOS_DO_FAMILIAR: readonly Secao[] = [
  {
    titulo: "Quem pode usar",
    itens: ["Só maiores de 18 anos, com o convite de alguém que trabalha na empresa. Ao aceitar, você confirma sua idade."],
  },
  {
    titulo: "O que guardamos",
    itens: [
      "Seu e-mail, escrito por você ao entrar.",
      "Sua senha, se o site pedir uma. Guardamos só um código que não permite descobri-la.",
      "O nome que a pessoa deu a você ao fazer o convite.",
      "Um código criado a partir do seu CPF, para cada pessoa ter uma conta só. O número só fica guardado, cifrado, se você o escrever no perfil.",
      "Seu nome, telefone, endereço, foto e CPF, só se você preencher no seu perfil. Você pode mudar ou apagar quando quiser.",
      "Os cupons que você gera e, quando usa um, a loja, a data e o valor economizado.",
      "Nas promoções de cashback, o saldo de cada uso e quando você o resgatou. É uma simulação: nenhum dinheiro é pago.",
      "Sua resposta sobre o cupom ter funcionado ou não e, se foi recusado, a loja, quando você disser.",
      "Seus favoritos, as lojas que você pede e de quais quer avisos.",
      "Se você ligar os avisos no celular, o endereço que o navegador cria para o seu aparelho e a data dos dois últimos avisos.",
      "Quando você entrou e o que fez de importante na conta, como aceitar estes termos, gerar um cupom ou consultar por um assistente de IA.",
    ],
  },
  {
    titulo: "Para que usamos",
    itens: [
      "Gerar seus cupons e impedir que alguém use o mesmo cupom duas vezes.",
      "Conferir com a loja os cupons recusados, tirar do ar a promoção que falha e dar outro cupom a quem teve a recusa.",
      "Mostrar seu perfil e seus favoritos só para você.",
      "Procurar as lojas mais pedidas. Nossa equipe vê quantas pessoas pediram cada uma, sem saber quem pediu.",
      "Avisar no celular, só se você ligar, até duas vezes por semana. O aviso passa pelo serviço do seu navegador, como o do Google ou o da Apple, sem dizer qual é a promoção. Você desliga quando quiser.",
      "Somar o uso de todos e mostrar à empresa o resultado do benefício.",
    ],
  },
  {
    titulo: "O que a empresa e quem convidou você veem",
    itens: [
      "A empresa não vê que você participa, nem seu e-mail, seu perfil ou seus cupons. O que você usa soma com o uso de quem convidou você, em totais com pelo menos 10 funcionários.",
      "Quem convidou você vê o nome que deu e que você já entrou. Não vê seu e-mail, seu perfil nem seus cupons.",
    ],
  },
  doFuncionario("O que a loja vê"),
  doFuncionario("Se você ligar um assistente de IA"),
  {
    titulo: "Se você não aceitar",
    itens: ["Você não gera cupons.", "Você pode voltar e aceitar quando quiser, ou pedir a quem convidou você para retirar o convite."],
  },
  {
    titulo: "Quando seu acesso termina",
    itens: [
      "Quando você quiser, pelo seu perfil; quando quem convidou você remover seu acesso; ou quando essa pessoa sair da empresa.",
      "Seu e-mail, seu perfil, seus favoritos, seus pedidos de loja e os avisos no celular são apagados na hora, e os cupons não usados são cancelados.",
      "Ficam os cupons já usados e o código criado a partir do seu CPF, para o limite de cada promoção valer se você voltar.",
      "Você deixa de ver o saldo de cashback, que é fictício.",
    ],
  },
];
