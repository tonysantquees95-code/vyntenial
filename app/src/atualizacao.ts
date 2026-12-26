// Atualização do Vyntenial: pergunta ao servidor da Mayvis AI qual é a versão mais nova e compara com a que está instalada.
import { validarVersao, type InfoVersao } from "./vetorial-kit/versao.ts";
export type { InfoVersao };
export { haNovaVersao, precisaConferir } from "./vetorial-kit/versao.ts";

/** Número do build (run do CI) gravado no app na hora de compilar. 0 = desenvolvimento/demonstração. */
export const BUILD: number = (() => {
  const bruto = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_BUILD;
  const n = Number(bruto);
  return Number.isInteger(n) && n > 0 ? n : 0;
})();

/** Repositório e instaladores aceitos (nome novo e antigo, na transição). */
export const REPOS_DO_VYNTENIAL = ["vyntenial", "vyntem"];
const ARQUIVOS_DO_VYNTENIAL = ["Vyntenial.apk", "Vyntem.apk", "VyntenialSetup.exe", "VyntemSetup.exe"];
export const TAMANHO_MAXIMO_DA_ATUALIZACAO = 512 * 1024 * 1024;

/** Só aceita o instalador publicado neste repositório e com SHA-256 (regra comum do vetorial-kit).
 *  Sem hash ou fora desse endereço, a atualização é recusada (nunca baixa "no escuro"). */
export function versaoValida(v: unknown): InfoVersao | null {
  if (v && typeof v === "object") {
    const tamanho = Number((v as Record<string, unknown>).tamanho) || 0;
    if (tamanho < 0 || tamanho > TAMANHO_MAXIMO_DA_ATUALIZACAO) return null;
  }
  return validarVersao(v, { repos: REPOS_DO_VYNTENIAL, arquivos: ARQUIVOS_DO_VYNTENIAL });
}

const REPOSITORIO = "tonysantquees95-code/vyntenial";

/** Plano B: pergunta direto ao GitHub (o repositório do Vyntenial é público), caso o servidor da Mayvis AI não responda. */
export async function versaoDoGithub(app: "vyntem-android" | "vyntem-windows"): Promise<InfoVersao | null> {
  const r = await fetch(`https://api.github.com/repos/${REPOSITORIO}/releases/latest`, { cache: "no-store", headers: { Accept: "application/vnd.github+json" } });
  if (!r.ok) return null;
  const o = (await r.json()) as { tag_name?: string; body?: string; assets?: { name?: string; size?: number; digest?: string; browser_download_url?: string }[] };
  const m = /^v?1\.(\d+)$/.exec(o.tag_name ?? "");
  const esperado = app === "vyntem-android" ? /^(?:vyntenial|vyntem)\.apk$/i : /^(?:vyntenial|vyntem)setup\.exe$/i;
  const arq = (o.assets ?? []).find((a) => esperado.test(a.name ?? ""));
  if (!m || !arq) return null;
  const dig = String(arq.digest ?? "");
  return versaoValida({ numero: Number(m[1]), tag: o.tag_name, notas: o.body, tamanho: arq.size, sha256: dig.toLowerCase().startsWith("sha256:") ? dig.slice(7) : "", url: arq.browser_download_url });
}

export async function procurarVersao(servidor: string, app: "vyntem-android" | "vyntem-windows"): Promise<InfoVersao | null> {
  try {
    const r = await fetch(`${servidor}/atualizacao?app=${app}`, { cache: "no-store" });
    if (r.ok) { const v = versaoValida(await r.json()); if (v) return v; }
  } catch { /* cai para o GitHub */ }
  try {
    const v = await versaoDoGithub(app);
    if (v) return v;
  } catch { /* sem internet */ }
  throw new Error("Não consegui consultar as atualizações agora. Confira a internet e tente de novo.");
}
