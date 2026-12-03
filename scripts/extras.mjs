// Gera os botões de link (assets/btn-*.svg) e a faixa de stack (assets/stack-*.svg).
// Texto vira desenho (paths) com a JetBrains Mono, então fica igual em qualquer computador.
// Ícones das stacks: devicon (MIT), em uma cor só.

import { readFile, writeFile } from "node:fs/promises";
import { create } from "fontkit";

const LINKS = [
  { id: "site", texto: "site", icone: "globo" },
  { id: "linkedin", texto: "linkedin", icone: "linkedin" },
  { id: "email", texto: "e-mail", icone: "carta" },
  { id: "curriculo", texto: "currículo", icone: "arquivo" },
];

const STACK = [
  ["python", "python-plain", "python"],
  ["javascript", "javascript-plain", "javascript"],
  ["nodejs", "nodejs-plain", "node"],
  ["express", "express-original", "express"],
  ["fastapi", "fastapi-plain", "fastapi"],
  ["postgresql", "postgresql-plain", "postgres"],
  ["mysql", "mysql-original", "mysql"],
  ["docker", "docker-plain", "docker"],
  ["git", "git-plain", "git"],
  ["amazonwebservices", "amazonwebservices-plain", "aws"],
  ["azure", "azure-plain", "azure"],
];

// mesma paleta do card
const TEMAS = {
  dark: { card: "#121214", border: "#26262B", fg: "#F4F4F5", muted: "#A1A1AA", faint: "#8B8B94", a1: "#FF5A1F", a2: "#FFB224" },
  light: { card: "#FCFCFC", border: "#E7E7EA", fg: "#111113", muted: "#5F5F67", faint: "#8E8E96", a1: "#EA4A0C", a2: "#F59E0B" },
};

// ícones de traço, 24x24
const ICONES = {
  globo: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
  linkedin: '<path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6z"/><rect x="2" y="9" width="4" height="12"/><circle cx="4" cy="4" r="2"/>',
  carta: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 6-10 7L2 6"/>',
  arquivo: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/>',
};

const RAIZ = new URL("../", import.meta.url);
const mono = create(await readFile(new URL("node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2", RAIZ)));

// texto -> path; devolve { d, w } com a largura em px
function texto(t, x, y, size, fill, extra = "") {
  const run = mono.layout(t), k = size / mono.unitsPerEm;
  let cx = 0, d = "";
  run.glyphs.forEach((g, i) => {
    const p = run.positions[i];
    const svg = g.path.toSVG();
    if (svg) d += `<path transform="translate(${(x + (cx + p.xOffset) * k).toFixed(2)} ${(y - p.yOffset * k).toFixed(2)}) scale(${k.toFixed(5)} ${(-k).toFixed(5)})" d="${svg}"/>`;
    cx += p.xAdvance;
  });
  return { svg: `<g fill="${fill}"${extra}>${d}</g>`, w: cx * k };
}
const largura = (t, size) => mono.layout(t).advanceWidth * (size / mono.unitsPerEm);

function grad(c) {
  return `<defs><linearGradient id="g" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="${c.a1}"/><stop offset="1" stop-color="${c.a2}"/></linearGradient></defs>`;
}

function botao(tema, l) {
  const c = TEMAS[tema], H = 40, S = 13.5;
  const tw = largura(l.texto, S);
  const W = Math.ceil(16 + 16 + 10 + tw + 10 + 9 + 16);
  const t = texto(l.texto, 42, 25, S, c.fg);
  const seta = `<path d="M${W - 25} 24.5l7-7M${W - 23} 17.5h5v5" fill="none" stroke="${c.faint}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${l.texto}">
${grad(c)}
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="${(H - 1) / 2}" fill="${c.card}" stroke="${c.border}"/>
<g transform="translate(16 12) scale(.6667)" fill="none" stroke="url(#g)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${ICONES[l.icone]}</g>
${t.svg}
${seta}
</svg>
`;
}

async function icone([dir, arq]) {
  const local = process.env.ICONES_DIR;
  const src = local
    ? await readFile(`${local}/${dir}/${arq}.svg`, "utf8")
    : await fetch(`https://cdn.jsdelivr.net/npm/devicon@2.18.0/icons/${dir}/${arq}.svg`).then((r) => {
        if (!r.ok) throw new Error(`ícone ${arq}: HTTP ${r.status}`);
        return r.text();
      });
  const paths = src.match(/<path[^>]*\/?>/g);
  if (!paths) throw new Error(`ícone sem path: ${arq}`);
  return paths.map((p) => p.replace(/\sfill="[^"]*"/g, "").replace(/\s?\/?>$/, "/>")).join("");
}

async function stack(tema, icones) {
  const c = TEMAS[tema], W = 800, H = 116, P = 28, slot = (W - 2 * P) / STACK.length, IC = 30;
  let b = "";
  STACK.forEach(([, , nome], i) => {
    const cx = P + slot * i + slot / 2;
    const lw = largura(nome, 11);
    const t = texto(nome, cx - lw / 2, 88, 11, c.faint);
    b += `<g class="fade" style="animation-delay:${(0.1 + i * 0.05).toFixed(2)}s"><g transform="translate(${(cx - IC / 2).toFixed(2)} 30) scale(${IC / 128})" fill="${c.muted}">${icones[i]}</g>${t.svg}</g>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Stack: ${STACK.map((s) => s[2]).join(", ")}">
<style>.fade{animation:fade .7s ease-out both;}@keyframes fade{from{opacity:0;transform:translateY(6px);}}@media (prefers-reduced-motion: reduce){.fade{animation:none;}}</style>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="14" fill="${c.card}" stroke="${c.border}"/>
${b}
</svg>
`;
}

const ASSETS = new URL("assets/", RAIZ);
const icones = await Promise.all(STACK.map(icone));
for (const tema of Object.keys(TEMAS)) {
  for (const l of LINKS) await writeFile(new URL(`btn-${l.id}-${tema}.svg`, ASSETS), botao(tema, l));
  await writeFile(new URL(`stack-${tema}.svg`, ASSETS), await stack(tema, icones));
}
console.log(`extras gerados · ${LINKS.length} botões · ${STACK.length} ícones`);
