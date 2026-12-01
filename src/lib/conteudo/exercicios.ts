/**
 * Exercícios do Apêndice A: questões próprias do apêndice, diferentes dos
 * quadros "Vamos praticar" das seções. Ficam em conteudo/exercicios/parte-N.md:
 *
 *   ## 2.2 Título da seção
 *   ### Exercício 1
 *   Enunciado...
 *   **Resolução.** Resposta... (vira o botão "Ver resolução")
 *
 * O número da seção liga cada grupo de exercícios à seção do manual.
 */
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { renderizar } from '../markdown/processador';
import { getSumario, type Parte, type Secao } from './manual';

export type Exercicio = {
  id: string;
  /** "Exercício 3" */
  titulo: string;
  html: string;
};

export type GrupoDeExercicios = { secao: Secao; exercicios: Exercicio[] };

const PASTA = path.resolve('conteudo/exercicios');

/** Lê todos os arquivos e devolve, por número de seção ("2.2"), os exercícios em Markdown. */
async function lerArquivos(): Promise<Map<string, { titulo: string; corpo: string }[]>> {
  const porSecao = new Map<string, { titulo: string; corpo: string }[]>();
  const arquivos = (await readdir(PASTA)).filter((a) => /^parte-\d+\.md$/.test(a)).sort();
  for (const arquivo of arquivos) {
    const texto = (await readFile(path.join(PASTA, arquivo), 'utf-8')).replace(/\r\n/g, '\n');
    // o que vem antes do primeiro "## " é só a introdução do arquivo
    for (const bloco of texto.split(/^## /m).slice(1)) {
      const numero = bloco.match(/^(\d+\.\d+)\s/)?.[1];
      if (!numero) throw new Error(`${arquivo}: título de seção sem número ("## ${bloco.split('\n')[0]}").`);
      const exercicios = bloco
        .split(/^### /m)
        .slice(1)
        .map((p) => {
          const [titulo, ...resto] = p.split('\n');
          return { titulo: titulo.trim(), corpo: resto.join('\n').trim() };
        });
      for (const ex of exercicios) {
        if (!/\*\*Resolução\.\*\*/.test(ex.corpo)) throw new Error(`${arquivo}, ${numero}, ${ex.titulo}: falta a "**Resolução.**".`);
      }
      porSecao.set(numero, [...(porSecao.get(numero) ?? []), ...exercicios]);
    }
  }
  return porSecao;
}

export async function getExercicios(): Promise<{ parte: Parte; grupos: GrupoDeExercicios[] }[]> {
  const [sumario, porSecao] = await Promise.all([getSumario(), lerArquivos()]);
  const numeros = new Set(sumario.flatMap(({ secoes }) => secoes.map((s) => s.data.numero)));
  for (const numero of porSecao.keys()) {
    if (!numeros.has(numero)) throw new Error(`conteudo/exercicios: a seção "${numero}" não existe no manual.`);
  }
  return Promise.all(
    sumario.map(async ({ parte, secoes }) => {
      const grupos: GrupoDeExercicios[] = [];
      for (const secao of secoes) {
        const lista = porSecao.get(secao.data.numero) ?? [];
        const exercicios: Exercicio[] = [];
        for (const [n, { titulo, corpo }] of lista.entries()) {
          exercicios.push({ id: `${secao.id}-ex-${n + 1}`, titulo, html: await renderizar(corpo) });
        }
        if (exercicios.length) grupos.push({ secao, exercicios });
      }
      return { parte, grupos };
    }),
  );
}
