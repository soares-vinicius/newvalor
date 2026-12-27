/**
 * QR code próprio, para não depender de um pacote: texto curto em UTF-8, correção de erros média (15%), versões 1 a 6.
 * Segue a norma ISO/IEC 18004.
 */

/** Por versão: bytes de correção em cada bloco e número de blocos. Os blocos de uma versão têm o mesmo tamanho. */
const VERSOES = [
  { total: 26, correcao: 10, blocos: 1 },
  { total: 44, correcao: 16, blocos: 1 },
  { total: 70, correcao: 26, blocos: 1 },
  { total: 100, correcao: 18, blocos: 2 },
  { total: 134, correcao: 24, blocos: 2 },
  { total: 172, correcao: 16, blocos: 4 },
];

/** Devolve as linhas do desenho; true é um quadrado escuro. */
export function gerarQr(texto: string): boolean[][] {
  const conteudo = new TextEncoder().encode(texto);
  const indice = VERSOES.findIndex(({ total, correcao, blocos }) => conteudo.length + 2 <= total - correcao * blocos);
  if (indice < 0) throw new Error("Texto longo demais para o QR code.");
  const versao = indice + 1;
  const bytes = intercalar(preencher(conteudo, VERSOES[indice]!), VERSOES[indice]!);

  let melhor: { desenho: boolean[][]; nota: number } | undefined;
  for (let mascara = 0; mascara < 8; mascara++) {
    const desenho = desenhar(versao, bytes, mascara);
    const nota = penalidade(desenho);
    if (!melhor || nota < melhor.nota) melhor = { desenho, nota };
  }
  return melhor!.desenho;
}

type Versao = (typeof VERSOES)[number];

/** Modo "byte" (0100), tamanho, conteúdo e enchimento até completar os dados da versão. */
function preencher(conteudo: Uint8Array, { total, correcao, blocos }: Versao): number[] {
  const bits = [0, 1, 0, 0];
  const juntar = (valor: number) => {
    for (let i = 7; i >= 0; i--) bits.push((valor >> i) & 1);
  };
  juntar(conteudo.length);
  conteudo.forEach(juntar);
  bits.push(0, 0, 0, 0);
  const dados: number[] = [];
  for (let i = 0; i < bits.length; i += 8) dados.push(parseInt(bits.slice(i, i + 8).join(""), 2));
  const capacidade = total - correcao * blocos;
  for (let enchimento = 0xec; dados.length < capacidade; enchimento ^= 0xec ^ 0x11) dados.push(enchimento);
  return dados;
}

/** Divide em blocos, calcula a correção de cada um e alterna os bytes entre eles. */
function intercalar(dados: number[], { correcao, blocos }: Versao): number[] {
  const tamanho = dados.length / blocos;
  const partes = Array.from({ length: blocos }, (_, i) => dados.slice(i * tamanho, (i + 1) * tamanho));
  const divisor = divisorDeReedSolomon(correcao);
  const correcoes = partes.map((parte) => restoDeReedSolomon(parte, divisor));
  return [partes, correcoes].flatMap((grupo) => grupo[0]!.flatMap((_, i) => grupo.map((bloco) => bloco[i]!)));
}

/** Multiplicação no corpo finito de 256 elementos, com o polinômio 0x11D. */
function multiplicar(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z;
}

function divisorDeReedSolomon(grau: number): number[] {
  const divisor = [...Array<number>(grau - 1).fill(0), 1];
  let raiz = 1;
  for (let i = 0; i < grau; i++) {
    for (let j = 0; j < grau; j++) divisor[j] = multiplicar(divisor[j]!, raiz) ^ (divisor[j + 1] ?? 0);
    raiz = multiplicar(raiz, 2);
  }
  return divisor;
}

function restoDeReedSolomon(dados: number[], divisor: number[]): number[] {
  const resto = divisor.map(() => 0);
  for (const byte of dados) {
    const fator = byte ^ resto.shift()!;
    resto.push(0);
    divisor.forEach((coeficiente, i) => (resto[i]! ^= multiplicar(coeficiente, fator)));
  }
  return resto;
}

const MASCARAS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

function desenhar(versao: number, bytes: number[], mascara: number): boolean[][] {
  const lado = versao * 4 + 17;
  const desenho = Array.from({ length: lado }, () => Array<boolean>(lado).fill(false));
  const fixo = Array.from({ length: lado }, () => Array<boolean>(lado).fill(false));
  const marcar = (x: number, y: number, escuro: boolean) => {
    if (x < 0 || y < 0 || x >= lado || y >= lado) return;
    desenho[y]![x] = escuro;
    fixo[y]![x] = true;
  };

  for (let i = 0; i < lado; i++) {
    marcar(6, i, i % 2 === 0);
    marcar(i, 6, i % 2 === 0);
  }
  // Os três quadrados dos cantos, com a margem clara, e o quadrado de alinhamento.
  for (const [cx, cy] of [[3, 3], [lado - 4, 3], [3, lado - 4]] as const) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const distancia = Math.max(Math.abs(dx), Math.abs(dy));
        marcar(cx + dx, cy + dy, distancia !== 2 && distancia !== 4);
      }
    }
  }
  if (versao > 1) {
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) marcar(lado - 7 + dx, lado - 7 + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  }

  // Correção média (00) e a máscara, com 10 bits de proteção próprios, gravados duas vezes.
  let resto = mascara;
  for (let i = 0; i < 10; i++) resto = (resto << 1) ^ ((resto >>> 9) * 0x537);
  const formato = ((mascara << 10) | resto) ^ 0x5412;
  const bit = (i: number) => ((formato >>> i) & 1) === 1;
  for (let i = 0; i <= 5; i++) marcar(8, i, bit(i));
  marcar(8, 7, bit(6));
  marcar(8, 8, bit(7));
  marcar(7, 8, bit(8));
  for (let i = 9; i < 15; i++) marcar(14 - i, 8, bit(i));
  for (let i = 0; i < 8; i++) marcar(lado - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i++) marcar(8, lado - 15 + i, bit(i));
  marcar(8, lado - 8, true);

  // O conteúdo sobe e desce em faixas de duas colunas, da direita para a esquerda, e pula a coluna 6.
  let posicao = 0;
  for (let direita = lado - 1; direita >= 1; direita -= 2) {
    if (direita === 6) direita = 5;
    const sobe = ((direita + 1) & 2) === 0;
    for (let passo = 0; passo < lado; passo++) {
      for (const x of [direita, direita - 1]) {
        const y = sobe ? lado - 1 - passo : passo;
        if (fixo[y]![x]) continue;
        const escuro = (((bytes[posicao >>> 3] ?? 0) >>> (7 - (posicao & 7))) & 1) === 1;
        desenho[y]![x] = escuro !== MASCARAS[mascara]!(x, y);
        posicao++;
      }
    }
  }
  return desenho;
}

/** Quanto menor, mais fácil para a câmera: evita faixas, blocos e desenhos parecidos com os cantos. */
function penalidade(desenho: boolean[][]): number {
  const lado = desenho.length;
  let nota = 0;
  const colunas = desenho.map((_, x) => desenho.map((linha) => linha[x]!));
  for (const linha of [...desenho, ...colunas]) {
    const texto = linha.map((escuro) => (escuro ? "1" : "0")).join("");
    for (const faixa of texto.match(/0{5,}|1{5,}/g) ?? []) nota += faixa.length - 2;
    for (const falso of ["10111010000", "00001011101"]) {
      for (let i = texto.indexOf(falso); i >= 0; i = texto.indexOf(falso, i + 1)) nota += 40;
    }
  }
  let escuros = 0;
  desenho.forEach((linha, y) =>
    linha.forEach((escuro, x) => {
      if (escuro) escuros++;
      const abaixo = desenho[y + 1];
      if (abaixo && x + 1 < lado && linha[x + 1] === escuro && abaixo[x] === escuro && abaixo[x + 1] === escuro) nota += 3;
    }),
  );
  return nota + Math.floor(Math.abs((escuros * 100) / (lado * lado) - 50) / 5) * 10;
}
