// Gera assets/card-dark.svg e assets/card-light.svg (layout bento).
// Pra mudar textos, edite só o bloco PERFIL abaixo.
// A Action .github/workflows/card.yml roda isso todo dia com o secret STATS_TOKEN,
// busca os números na API do GitHub e salva em assets/stats.json.
// Sem token (rodando local), usa o último assets/stats.json.

import { readFile, writeFile } from "node:fs/promises";

const PERFIL = {
  nome: "cauã andrade condé",
  papel: "backend dev · são paulo",
  agora: "typescript · aws · Microsoft Certified AI-900",
  stack: "node · python · postgres · docker · aws",
  rodape: "a maioria compila",
  ignorarLinguagens: [], // ex.: ["HTML", "CSS"]
};

const TEMAS = {
  dark: { card: "#121214", border: "#26262B", fg: "#F4F4F5", muted: "#A1A1AA", faint: "#8B8B94",
    a1: "#FF5A1F", a2: "#FFB224", glow: 0.55, brilho: "#FFFFFF", brilhoOp: 0.07, halo: 0.18,
    heat: ["#1C1C20", "#3A1C0C", "#7A3210", "#E2560F"], langs: ["url(#grad)", "#FFB547", "#A1A1AA", "#52525B"] },
  light: { card: "#FCFCFC", border: "#E7E7EA", fg: "#111113", muted: "#5F5F67", faint: "#8E8E96",
    a1: "#EA4A0C", a2: "#F59E0B", glow: 0.25, brilho: "#FF7A1A", brilhoOp: 0.07, halo: 0.10,
    heat: ["#EFEFF1", "#FED7AA", "#FDBA74", "#F97316"], langs: ["url(#grad)", "#FBBF24", "#71717A", "#D4D4D8"] },
};

// Fontes: Bricolage Grotesque 700 + JetBrains Mono 400/500 (OFL), via npm @fontsource.
// A Action instala os pacotes antes de rodar (veja .github/workflows/card.yml).
const FONTES = {
  Brico: [[700, "bricolage-grotesque/files/bricolage-grotesque-latin-700-normal.woff2"]],
  JBM: [[400, "jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2"], [500, "jetbrains-mono/files/jetbrains-mono-latin-500-normal.woff2"]],
};
let FONTS = "";
async function carregarFontes() {
  const base = new URL("../node_modules/@fontsource/", import.meta.url);
  for (const [familia, pesos] of Object.entries(FONTES))
    for (const [peso, arq] of pesos) {
      const b64 = (await readFile(new URL(arq, base))).toString("base64");
      FONTS += `@font-face{font-family:"${familia}";font-weight:${peso};src:url(data:font/woff2;base64,${b64}) format("woff2");}`;
    }
}

// ---------------- dados ----------------
async function buscar(token) {
  const gql = async (query, variables = {}) => {
    const r = await fetch("https://api.github.com/graphql", {
      method: "POST",
      headers: { Authorization: `bearer ${token}`, "Content-Type": "application/json", "User-Agent": "card-readme" },
      body: JSON.stringify({ query, variables }),
    });
    const j = await r.json();
    if (!r.ok || j.errors) throw new Error(JSON.stringify(j.errors || j));
    return j.data;
  };

  const { viewer: v } = await gql(`query {
    viewer {
      login createdAt
      publicos: repositories(privacy: PUBLIC, ownerAffiliations: OWNER) { totalCount }
      contributionsCollection { contributionCalendar { totalContributions weeks { contributionDays { contributionCount weekday } } } }
    }
  }`);

  // commits de todos os anos (inclui privados, porque o token é seu)
  let commits = 0;
  const hoje = new Date();
  for (let ano = new Date(v.createdAt).getUTCFullYear(); ano <= hoje.getUTCFullYear(); ano++) {
    const from = new Date(Date.UTC(ano, 0, 1)).toISOString();
    const to = ano === hoje.getUTCFullYear() ? hoje.toISOString() : new Date(Date.UTC(ano, 11, 31, 23, 59, 59)).toISOString();
    const d = await gql(`query($from: DateTime!, $to: DateTime!) { viewer { contributionsCollection(from: $from, to: $to) { totalCommitContributions } } }`, { from, to });
    commits += d.viewer.contributionsCollection.totalCommitContributions;
  }

  const prs = (await gql(`query($q: String!) { search(query: $q, type: ISSUE) { issueCount } }`, { q: `is:pr is:merged author:${v.login}` })).search.issueCount;

  // stars dos repos públicos + linguagens de todos os seus repos (sem forks)
  let stars = 0, cursor = null;
  const bytes = {};
  do {
    const d = await gql(`query($after: String) { viewer { repositories(first: 100, after: $after, ownerAffiliations: OWNER) {
      pageInfo { hasNextPage endCursor }
      nodes { isFork isPrivate stargazerCount languages(first: 10) { edges { size node { name } } } }
    } } }`, { after: cursor });
    const rp = d.viewer.repositories;
    for (const n of rp.nodes) {
      if (!n.isPrivate) stars += n.stargazerCount;
      if (n.isFork) continue;
      for (const e of n.languages.edges) {
        if (PERFIL.ignorarLinguagens.includes(e.node.name)) continue;
        bytes[e.node.name] = (bytes[e.node.name] || 0) + e.size;
      }
    }
    cursor = rp.pageInfo.hasNextPage ? rp.pageInfo.endCursor : null;
  } while (cursor);

  const totalB = Object.values(bytes).reduce((a, b) => a + b, 0) || 1;
  const ordem = Object.entries(bytes).sort((a, b) => b[1] - a[1]);
  let langs = ordem.slice(0, 3).map(([name, b]) => ({ name, pct: Math.round((b / totalB) * 100) }));
  const resto = 100 - langs.reduce((a, l) => a + l.pct, 0);
  if (ordem.length > 3 && resto > 0) langs.push({ name: "outras", pct: resto });
  langs = langs.filter((l) => l.pct > 0);

  const cal = v.contributionsCollection.contributionCalendar.weeks.map((w) => {
    const dias = Array(7).fill(null);
    for (const d of w.contributionDays) dias[d.weekday] = d.contributionCount;
    return dias;
  });

  return {
    commits, prs, repos: v.publicos.totalCount, stars, langs, cal,
    contribAno: v.contributionsCollection.contributionCalendar.totalContributions,
    atualizado: hoje.toISOString(),
  };
}

// ---------------- desenho ----------------
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const fmt = (n) => Number(n).toLocaleString("pt-BR");

const CSS = `
.n{font-family:"Brico",system-ui,sans-serif;font-weight:700;}
.m{font-family:"JBM",ui-monospace,Menlo,Consolas,monospace;font-weight:400;}
.mb{font-family:"JBM",ui-monospace,Menlo,Consolas,monospace;font-weight:500;}
.up{letter-spacing:.12em;}
.roll{animation:roll 1.6s cubic-bezier(.16,.84,.24,1) both;}
@keyframes roll{from{transform:translateY(0);}}
.fade{animation:fade .7s ease-out both;}
@keyframes fade{from{opacity:0;transform:translateY(6px);}}
.col{animation:col .5s ease-out both;}
@keyframes col{from{opacity:0;}}
.brilho{transform:translateX(1100px) skewX(-20deg);animation:brilho 1.6s cubic-bezier(.4,0,.2,1) 1.1s both;}
@keyframes brilho{from{transform:translateX(-260px) skewX(-20deg);}}
@media (prefers-reduced-motion: reduce){.roll,.fade,.col,.brilho{animation:none;}}`;

let uid = 0;
function odometro(c, valor, x, y, size, delay) {
  const s = fmt(valor), cw = size * 0.6, H = size * 1.3, id = `od${uid++}`;
  let out = `<clipPath id="${id}"><rect x="${x - 2}" y="${y - size * 0.95}" width="${s.length * cw + 4}" height="${size * 1.25}"/></clipPath><g clip-path="url(#${id})" fill="${c.fg}">`;
  [...s].forEach((ch, i) => {
    const cx = x + i * cw;
    if (!/\d/.test(ch)) { out += `<text class="mb" x="${cx}" y="${y}" font-size="${size}">${esc(ch)}</text>`; return; }
    let col = "";
    for (let k = 0; k <= 9; k++) col += `<text class="mb" x="${cx}" y="${y + k * H}" font-size="${size}">${k}</text>`;
    out += `<g class="roll" style="transform:translateY(${-ch * H}px);animation-delay:${(delay + i * 0.07).toFixed(2)}s">${col}</g>`;
  });
  return out + "</g>";
}

function niveis(cal) {
  const nz = cal.flat().filter((v) => v > 0).sort((a, b) => a - b);
  const q = (p) => nz[Math.min(nz.length - 1, Math.floor(p * nz.length))] ?? 1;
  const t = [q(0.25), q(0.5), q(0.75)];
  return (v) => (!v ? 0 : v <= t[0] ? 1 : v <= t[1] ? 2 : v <= t[2] ? 3 : 4);
}

function svg(tema, d) {
  const c = TEMAS[tema]; uid = 0;
  const W = 800, G = 12, P = 28, R = 14;
  const fade = (dl, inner) => `<g class="fade" style="animation-delay:${dl}s">${inner}</g>`;
  const label = (x, y, t) => `<text class="m up" x="${x}" y="${y}" font-size="12" fill="${c.faint}">${esc(t.toUpperCase())}</text>`;
  const caixa = (y, h) => ({ y, h, rect: `<rect x=".5" y="${y + 0.5}" width="${W - 1}" height="${h - 1}" rx="${R}"/>` });

  const c1 = caixa(0, 150), c2 = caixa(c1.h + G, 120);
  const y3 = c2.y + c2.h + G, cell = (W - 2 * P - 52 * 3) / 53, hy = y3 + P + 22;
  const lby = hy + 7 * (cell + 3) + 24;
  const c3 = caixa(y3, lby - y3 + 6 + 30 + P);
  const H = Math.round(c3.y + c3.h);

  const defs = `<defs>
<linearGradient id="grad" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${c.a1}"/><stop offset="1" stop-color="${c.a2}"/></linearGradient>
<linearGradient id="gradV" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="${c.a1}"/><stop offset="1" stop-color="${c.a2}"/></linearGradient>
<linearGradient id="fio" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${c.a1}" stop-opacity="0"/><stop offset=".35" stop-color="${c.a1}"/><stop offset=".65" stop-color="${c.a2}"/><stop offset="1" stop-color="${c.a2}" stop-opacity="0"/></linearGradient>
<radialGradient id="halo" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(120 0) scale(520 220)"><stop offset="0" stop-color="${c.a1}" stop-opacity="${c.halo}"/><stop offset="1" stop-color="${c.a1}" stop-opacity="0"/></radialGradient>
<linearGradient id="faixa" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${c.brilho}" stop-opacity="0"/><stop offset=".5" stop-color="${c.brilho}" stop-opacity="${c.brilhoOp}"/><stop offset="1" stop-color="${c.brilho}" stop-opacity="0"/></linearGradient>
<filter id="glow" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="3"/></filter>
<clipPath id="cards">${c1.rect}${c2.rect}${c3.rect}</clipPath>
<clipPath id="topo">${c1.rect}</clipPath>
</defs>`;

  // fundos dos cards
  let b = [c1, c2, c3].map((k, i) => fade((i * 0.08).toFixed(2), k.rect.replace("/>", ` fill="${c.card}" stroke="${c.border}"/>`))).join("");
  // halo laranja + fio de luz no topo do card principal
  b += fade(0.1, `<rect x="0" y="0" width="${W}" height="${c1.h}" fill="url(#halo)" clip-path="url(#topo)"/><path d="M60 .5H${W - 60}" stroke="url(#fio)" stroke-width="1.2"/>`);

  // card 1: nome em destaque + agora/stack à direita
  b += fade(0.12, `<text class="n" x="${P}" y="72" font-size="38" fill="${c.fg}">${esc(PERFIL.nome)}</text>`);
  b += fade(0.2, `<circle cx="${P + 4}" cy="105" r="5" fill="url(#gradV)" filter="url(#glow)" opacity="${c.glow}"/><circle cx="${P + 4}" cy="105" r="4" fill="url(#gradV)"/><text class="m" x="${P + 16}" y="110" font-size="15" fill="${c.muted}">${esc(PERFIL.papel)}</text>`);
  const rx = W - P - Math.max(PERFIL.stack.length, PERFIL.agora.length) * 12.5 * 0.6;
  b += fade(0.26, label(rx, 50, "agora") + `<text class="m" x="${rx}" y="71" font-size="12.5" fill="${c.fg}">${esc(PERFIL.agora)}</text>`);
  b += fade(0.32, label(rx, 99, "stack") + `<text class="m" x="${rx}" y="120" font-size="12.5" fill="${c.fg}">${esc(PERFIL.stack)}</text>`);

  // card 2: 4 números lado a lado
  const colW = (W - 2 * P) / 4;
  [["commits", "commits"], ["prs", "prs mergeados"], ["repos", "repositórios"], ["stars", "stars"]].forEach(([k, l], i) => {
    const x = P + i * colW, y = c2.y + 60;
    if (i) b += fade(0.3, `<line x1="${x - 18}" y1="${c2.y + 26}" x2="${x - 18}" y2="${c2.y + c2.h - 26}" stroke="${c.border}"/>`);
    b += odometro(c, d[k], x, y, 34, 0.35 + i * 0.1);
    b += fade((0.35 + i * 0.1).toFixed(2), label(x, y + 26, l));
  });

  // card 3: mapa acendendo + linguagens
  b += fade(0.4, `<text class="m" x="${P}" y="${y3 + P + 6}" font-size="13" fill="${c.muted}">último ano</text><text class="m" x="${W - P}" y="${y3 + P + 6}" text-anchor="end" font-size="13" fill="${c.muted}">${fmt(d.contribAno)} contribuições · ${esc(PERFIL.rodape)}</text>`);
  const lv = niveis(d.cal);
  d.cal.slice(-53).forEach((sem, w) => {
    let col = "";
    sem.forEach((v, dia) => {
      if (v === null) return;
      const x = (P + w * (cell + 3)).toFixed(2), y = (hy + dia * (cell + 3)).toFixed(2), s = cell.toFixed(2);
      const n = lv(v);
      if (n === 4) col += `<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="2" fill="url(#gradV)" filter="url(#glow)" opacity="${c.glow}"/>`;
      col += `<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="2" fill="${n === 4 ? "url(#gradV)" : c.heat[n]}"/>`;
    });
    b += `<g class="col" style="animation-delay:${(0.55 + w * 0.02).toFixed(3)}s">${col}</g>`;
  });
  let barra = "", bx = P;
  const bw = W - 2 * P - (d.langs.length - 1) * 3;
  d.langs.forEach((l, i) => {
    const w = bw * (l.pct / 100);
    barra += `<rect x="${bx.toFixed(2)}" y="${lby}" width="${w.toFixed(2)}" height="6" rx="3" fill="${c.langs[i]}"/>`;
    bx += w + 3;
  });
  let lx = P;
  d.langs.forEach((l, i) => {
    const t = `${l.name} ${l.pct}%`;
    barra += `<circle cx="${lx + 5}" cy="${lby + 24}" r="4.5" fill="${c.langs[i]}"/><text class="m" x="${lx + 16}" y="${lby + 29}" font-size="13" fill="${c.muted}">${esc(t)}</text>`;
    lx += 16 + t.length * 7.8 + 26;
  });
  b += fade(1.3, barra);

  // brilho: uma faixa de luz atravessa os cards uma vez
  b += `<g clip-path="url(#cards)"><rect class="brilho" x="0" y="-40" width="180" height="${H + 80}" fill="url(#faixa)"/></g>`;

  const desc = `${PERFIL.nome}, ${PERFIL.papel}. ${fmt(d.commits)} commits, ${d.prs} PRs mergeados, ${d.repos} repositórios, ${d.stars} stars. ${fmt(d.contribAno)} contribuições no último ano.`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="t">
<title id="t">${esc(desc)}</title>
<style>${FONTS}${CSS}</style>
${defs}
${b}
</svg>
`;
}

// ---------------- main ----------------
await carregarFontes();
const ASSETS = new URL("../assets/", import.meta.url);
let dados = JSON.parse(await readFile(new URL("stats.json", ASSETS), "utf8"));
if (process.env.GH_TOKEN) {
  try {
    dados = await buscar(process.env.GH_TOKEN);
    await writeFile(new URL("stats.json", ASSETS), JSON.stringify(dados));
  } catch (e) {
    console.error("Falha ao buscar na API, usando o stats.json anterior:", e.message);
    if (process.env.CI) process.exitCode = 1;
  }
}
for (const tema of Object.keys(TEMAS)) await writeFile(new URL(`card-${tema}.svg`, ASSETS), svg(tema, dados));
console.log(`card gerado · ${fmt(dados.commits)} commits · ${dados.prs} prs · ${dados.repos} repos · ${dados.stars} stars`);
