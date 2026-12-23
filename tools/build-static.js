#!/usr/bin/env node
/* ===========================================================
   이성과 본질 — 정적 페이지 생성기
   -----------------------------------------------------------
   js/books-data.js (와 덮어쓰기 파일, previews-data.js)를 읽어
   검색엔진이 자바스크립트 없이도 읽을 수 있는 HTML을 만듭니다.

   만드는 것
     1) books/<id>.html  — 책마다 한 쪽. 제목·소개·구매처·미리 읽기·목차가
                           HTML 안에 직접 들어갑니다.
     2) index.html       — '신간'·'출간 예정' 칸에 표지 카드를 미리 채움
     3) books.html       — 도서 진열, '전체 도서 색인', 구조화 데이터(ItemList)
     4) sitemap.xml      — 바뀐 쪽만 날짜 갱신
     5) 모든 쪽의 js/css 주소 뒤 ?v= 값을 파일 내용에 맞춰 갱신(캐시 문제 방지)

   사용법 (저장소 루트에서)
     node tools/build-static.js

   책 정보를 고칠 때는 지금처럼 js/books-data.js만 고치고
   이 스크립트를 한 번 돌린 뒤 커밋·푸시하면 됩니다.
   브라우저에서는 예전처럼 main.js가 화면을 다시 그리므로
   방문자가 보는 모습은 달라지지 않습니다.
   =========================================================== */

const fs = require("fs");
const path = require("path");
const vm = require("vm");
const crypto = require("crypto");

const ROOT = path.resolve(__dirname, "..");
const SITE = "https://reason-essence.com";
const TODAY = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10); // 한국 날짜

/* ---------- 도구 ---------- */

const rd = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8").replace(/^﻿/, "");
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
const changed = [];

function writeIfChanged(rel, text) {
  const full = path.join(ROOT, rel);
  const raw = fs.existsSync(full) ? fs.readFileSync(full, "utf8") : null;
  const bom = raw && raw.charCodeAt(0) === 0xfeff ? "﻿" : ""; // 원래 BOM이 있던 파일은 그대로 유지
  const old = raw == null ? null : raw.replace(/^﻿/, "");
  if (old === text) return false;
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, bom + text, "utf8");
  changed.push(rel);
  return true;
}

const esc = (s) =>
  String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const plain = (s) =>
  String(s || "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/p>\s*<p>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();

function clip(s, n) {
  s = plain(s);
  return s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…";
}

function formatDate(v) {
  const p = String(v || "").split("-");
  return p.length === 3 ? `${p[0]}. ${Number(p[1])}. ${Number(p[2])}` : v || "";
}

/* ---------- 데이터 읽기 ---------- */

const ctx = {};
vm.createContext(ctx);
function runData(rel) {
  if (!exists(rel)) return;
  const code = rd(rel).replace(/^(const|let)\s+([A-Z_][A-Z0-9_]*)\s*=/gm, "var $2 =");
  vm.runInContext(code, ctx, { filename: rel });
}

// main.js 앞에서 불러오는 데이터 파일을 index.html의 순서대로 읽음 (덮어쓰기 파일 포함)
const indexHtml = rd("index.html");
const dataScripts = [...indexHtml.matchAll(/<script src="(js\/[^"?]+)(?:\?[^"]*)?"><\/script>/g)]
  .map((m) => m[1])
  .filter((f) => !/\/(main|logo)\.js$/.test(f));
if (!dataScripts.includes("js/books-data.js")) dataScripts.unshift("js/books-data.js");
dataScripts.forEach(runData);
runData("js/previews-data.js");

const BOOKS = ctx.BOOKS;
const STORES = ctx.STORES || [];
const PREVIEWS = ctx.BOOK_PREVIEWS || {};
if (!Array.isArray(BOOKS) || !BOOKS.length) {
  console.error("js/books-data.js에서 BOOKS를 읽지 못했습니다.");
  process.exit(1);
}

/* main.js의 홈 진열 설정을 그대로 가져옴 (한 곳만 고치면 되도록) */
const mainJs = rd("js/main.js");
const grabArray = (name, fallback) => {
  const m = mainJs.match(new RegExp(`const ${name}\\s*=\\s*(\\[[^\\]]*\\])`));
  try {
    return m ? JSON.parse(m[1].replace(/'/g, '"')) : fallback;
  } catch (e) {
    return fallback;
  }
};
const NEW_RELEASE_LIMIT = Number((mainJs.match(/NEW_RELEASE_LIMIT\s*=\s*(\d+)/) || [])[1] || 4);
const tieOrder = grabArray("newReleaseTieOrder", []);
const featuredIds = grabArray("featuredIds", []);
const forthcomingPriority = grabArray("forthcomingPriority", []);

/* ---------- 책 관련 계산 (main.js와 같은 규칙) ---------- */

const isPub = (b) => !!(b && b.published);
const statusLabel = (b) => (isPub(b) ? "출간" : "출간 예정");
const byDateDesc = (a, b) => String(b.pubDate || "").localeCompare(String(a.pubDate || ""));
const storeList = (b) =>
  STORES.filter((s) => b.stores && (b.stores[s.key] || "").trim()).map((s) => ({
    label: s.label,
    url: b.stores[s.key].trim()
  }));
const previewOf = (b) => {
  const p = PREVIEWS[b.id] || b.preview;
  return Array.isArray(p) && p.length ? p : null;
};
const imgAbs = (b) => (b.image ? `${SITE}/${b.image.replace(/^\//, "")}` : `${SITE}/og-image.png`);

function sortPublishedFirst(list) {
  const pub = list.filter(isPub).sort(byDateDesc);
  const rank = (b) => {
    const i = forthcomingPriority.indexOf(b.id);
    return i === -1 ? Infinity : i;
  };
  const rest = list.filter((b) => !isPub(b)).sort((a, b) => (rank(a) === rank(b) ? 0 : rank(a) - rank(b)));
  return pub.concat(rest);
}

function homeNewReleases() {
  const tie = (b) => {
    const i = tieOrder.indexOf(b.id);
    return i === -1 ? tieOrder.length : i;
  };
  return BOOKS.filter(isPub)
    .sort((a, b) => byDateDesc(a, b) || tie(a) - tie(b))
    .slice(0, NEW_RELEASE_LIMIT);
}

function homeForthcoming() {
  const featured = featuredIds.map((id) => BOOKS.find((b) => b.id === id)).filter((b) => b && !isPub(b));
  const fill = BOOKS.filter((b) => !isPub(b) && !featured.includes(b));
  while (featured.length < 4 && fill.length) featured.push(fill.shift());
  return featured.slice(0, 4);
}

/* ---------- 캐시 버전 ---------- */

const verCache = {};
function ver(rel) {
  if (!(rel in verCache)) {
    verCache[rel] = exists(rel)
      ? crypto.createHash("md5").update(fs.readFileSync(path.join(ROOT, rel))).digest("hex").slice(0, 8)
      : "";
  }
  return verCache[rel];
}
function bumpAssetVersions(html) {
  return html.replace(/(src|href)="((?:\.\.\/)?)((?:js|css)\/[\w.-]+\.(?:js|css))(?:\?v=[^"]*)?"/g, (m, attr, up, rel) =>
    ver(rel) ? `${attr}="${up}${rel}?v=${ver(rel)}"` : m
  );
}

/* ---------- 조각 HTML ---------- */

function cardHTML(b, prefix) {
  return `
      <article class="book-card${isPub(b) ? " is-published" : ""}">
        <a class="book-card-link" href="${prefix}books/${b.id}.html">
          <div class="cover">
            <img src="${prefix}${esc(b.image || "")}" alt="${esc(b.title)} 표지" loading="lazy">
          </div>
          <div class="meta">
            <div class="status">${statusLabel(b)}</div>
            <h3>${b.title}</h3>
            <div class="subtitle">${b.subtitle || ""}</div>
            <p class="desc">${b.desc || ""}</p>
          </div>
        </a>
      </article>`;
}

function dividerHTML() {
  return `
      <div class="book-divider" role="separator" aria-label="여기까지 출간된 책, 여기부터 출간 예정인 책">
        <div class="book-divider-inner">
          <span class="bd-prev"><span class="bd-arrow" aria-hidden="true">←</span>출간된 책</span>
          <span class="bd-rule" aria-hidden="true"></span>
          <span class="bd-next">출간 예정<span class="bd-arrow" aria-hidden="true">→</span></span>
        </div>
      </div>`;
}

function excerptHTML(b) {
  const pv = previewOf(b);
  if (!pv) return "";
  const first = pv[0];
  const paras = (first.paragraphs || []).slice(0, 3);
  return `
      <section class="detail-section excerpt-section" id="excerpt">
        <div class="excerpt-kicker">미리 읽기 · ${esc(first.label || "")}</div>
        <h2>${first.title || b.title}</h2>
        <div class="excerpt-body">
          ${paras.map((p) => `<p>${p}</p>`).join("\n          ")}
        </div>
        <p class="excerpt-more"><button type="button" class="btn" data-preview-more>이어서 읽기 · ${pv.length}쪽</button></p>
      </section>`;
}

function tocHTML(b) {
  return (b.toc || [])
    .map((s) => {
      const ch = s.chapters || [];
      const list = ch.length ? `<ul class="toc-list">${ch.map((c) => `<li>${c}</li>`).join("")}</ul>` : "";
      return `<div class="toc-part">${s.part ? `<h3 class="toc-part-title">${s.part}</h3>` : ""}${list}</div>`;
    })
    .join("\n          ");
}

// 문자열 하나 또는 문단 배열 → <p> 여러 개 (main.js의 parasHTML과 같음)
function parasHTML(text) {
  const list = Array.isArray(text) ? text : [text || "준비 중입니다."];
  return list.map((p) => `<p>${p}</p>`).join("\n        ");
}

function keyPointsHTML(b) {
  const pts = b.keyPoints || [];
  if (!pts.length) return "";
  return `
      <section class="detail-section">
        <h2>핵심 요점</h2>
        <ul class="key-points">${pts.map((p) => `<li>${p}</li>`).join("")}</ul>
      </section>`;
}

function bookDetailStatic(b) {
  const stores = storeList(b);
  const final = isPub(b) || b.tocFinal;
  const toc = tocHTML(b);
  return `
    <div class="detail-top">
      <div class="detail-cover">
        <img src="../${esc(b.image || "")}" alt="${esc(b.title)} 표지">
      </div>
      <div class="detail-info">
        <span class="pill">${esc(b.category || "")}</span>
        <div class="status" style="margin-top:14px;">${statusLabel(b)}${isPub(b) && b.pubDate ? ` · ${formatDate(b.pubDate)}` : ""}</div>
        <h1>${b.title}</h1>
        <div class="subtitle">${b.subtitle || ""}</div>
        ${b.headline ? `<p class="headline">${b.headline}</p>` : ""}
        <p class="desc">${b.desc || ""}</p>
        ${
          stores.length
            ? `<div class="detail-stores">
          <span class="detail-stores-label">구매처</span>
          ${stores.map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${s.label}</a>`).join("\n          ")}
        </div>`
            : ""
        }
      </div>
    </div>

    <div class="detail-sections">${excerptHTML(b)}
      <section class="detail-section">
        <h2>${final ? "책 소개" : "기획 의도"}</h2>
        ${parasHTML(b.intent)}
      </section>
      <section class="detail-section">
        <h2>예상 독자</h2>
        ${parasHTML(b.audience)}
      </section>${keyPointsHTML(b)}
      <section class="detail-section">
        <h2>${final ? "목차" : "목차(안)"}</h2>
        ${toc ? toc + (final ? "" : `\n        <p class="toc-note">* ${b.tocNote || "목차는 출간 전 최종 확정될 수 있습니다."}</p>`) : "<p>목차는 출간 준비 중 순차적으로 공개됩니다.</p>"}
      </section>
    </div>

    <div style="text-align:center; margin-top:56px;">
      <a href="../books.html" class="btn">← 도서목록으로 돌아가기</a>
    </div>`;
}

function bookJsonLd(b) {
  const data = {
    "@context": "https://schema.org",
    "@type": "Book",
    name: plain(b.title),
    alternateName: plain(b.subtitle),
    description: plain(b.desc),
    inLanguage: "ko",
    bookFormat: "https://schema.org/EBook",
    url: `${SITE}/books/${b.id}.html`,
    image: imgAbs(b),
    genre: b.category || undefined,
    author: { "@type": "Person", name: "김동희", url: `${SITE}/author.html` },
    publisher: { "@type": "Organization", name: "이성과 본질", url: `${SITE}/` }
  };
  if (isPub(b) && b.pubDate) data.datePublished = b.pubDate;
  const stores = storeList(b);
  if (stores.length) data.sameAs = stores.map((s) => s.url);
  return JSON.stringify(data, null, 1);
}

/* ---------- 사이트 하단 ----------
   출판사 정보는 여기 한 곳만 고치고 스크립트를 다시 돌리면 모든 쪽에 반영됩니다.
   빈칸("")으로 둔 항목은 화면에 나오지 않습니다. */
const PUBLISHER = {
  ceo: "김동희",
  registration: "제2026-000040호", // 출판등록
  bizNo: "405-93-17260", // 사업자등록번호
  address: "서울시 서초구 사평대로 52길 6",
  phone: "",
  email: "donghee35@gmail.com"
};

function siteFooterHTML(prefix) {
  const item = (label, value) =>
    value ? `<span>${label ? `<span class="foot-label">${label}</span> ` : ""}${value}</span>` : "";
  const line = (...items) => {
    const shown = items.filter(Boolean).join(" ");
    return shown ? `\n        <p>${shown}</p>` : "";
  };
  const mail = PUBLISHER.email ? `<a href="mailto:${PUBLISHER.email}">${PUBLISHER.email}</a>` : "";
  return `<footer class="site-footer">
  <div class="wrap foot-main">
    <div class="foot-about">
      <div class="foot-info">${line(item("대표", PUBLISHER.ceo), item("출판등록", PUBLISHER.registration), item("사업자등록번호", PUBLISHER.bizNo))}${line(item("주소", PUBLISHER.address), item("전화", PUBLISHER.phone))}${line(item("", mail))}
      </div>
    </div>
    <nav class="foot-col" aria-label="하단 메뉴">
      <h2>둘러보기</h2>
      <a href="${prefix}books.html">도서목록</a>
      <a href="${prefix}author.html">소개</a>
      <a href="${prefix}press.html">소식</a>
    </nav>
    <div class="foot-col">
      <h2>문의</h2>
      <a href="${prefix}contact.html">강연 · 북토크</a>
      <a href="${prefix}contact.html">도서관 · 단체 구매</a>
      <a href="${prefix}contact.html">원고 투고</a>
      <a href="${prefix}contact.html">보도 · 협업</a>
    </div>
  </div>
  <div class="wrap foot-bottom">
    <div>&copy; 2026 이성과 본질. All rights reserved.</div>
    <a href="${SITE}">reason-essence.com</a>
  </div>
</footer>`;
}

const replaceFooter = (html) =>
  html.replace(/<footer class="site-footer">[\s\S]*?<\/footer>/, () => siteFooterHTML(""));

function bookPage(b) {
  const title = `${plain(b.title)} | 이성과 본질`;
  const desc = esc(clip(b.desc, 155));
  const url = `${SITE}/books/${b.id}.html`;
  const scripts = ["js/logo.js", ...dataScripts, "js/previews-data.js", "js/main.js"];
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${desc}">
<!-- 이 파일은 tools/build-static.js가 js/books-data.js로부터 만듭니다. 직접 고치지 말고 books-data.js를 고친 뒤 스크립트를 다시 돌리세요. -->
<!-- SEO/SNS -->
<link rel="canonical" href="${url}">
<meta property="og:type" content="book">
<meta property="og:site_name" content="이성과 본질">
<meta property="og:locale" content="ko_KR">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${desc}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${esc(imgAbs(b))}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${desc}">
<meta name="twitter:image" content="${esc(imgAbs(b))}">
<!-- /SEO/SNS -->
<link rel="icon" id="favicon-link">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@500;600;700&family=Noto+Sans+KR:wght@400;500&display=swap" rel="stylesheet">
<link rel="stylesheet" as="style" crossorigin href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard/dist/web/static/pretendard.css" />
<link rel="stylesheet" href="../css/style.css">
<link rel="stylesheet" href="../css/footer-fix.css">
<script type="application/ld+json">
${bookJsonLd(b)}
</script>
</head>
<body>

<header class="site-header">
  <div class="wrap">
    <a href="../index.html" class="brand">
      <img class="site-logo" alt="이성과 본질 — Reason &amp; Essence">
    </a>
    <nav class="main-nav">
      <ul>
        <li><a href="../index.html">홈</a></li>
        <li><a href="../books.html" class="active">도서목록</a></li>
        <li><a href="../author.html">소개</a></li>
        <li><a href="../press.html">소식</a></li>
        <li><a href="../contact.html">문의</a></li>
      </ul>
    </nav>
    <button class="nav-toggle" aria-label="메뉴 열기">☰</button>
  </div>
</header>

<section class="page-banner">
  <div class="wrap">
    <div class="eyebrow">${esc(b.category || "")} · ${statusLabel(b)}</div>
    <h1>${b.title}</h1>
    <p>${b.subtitle || ""}</p>
  </div>
</section>

<section style="padding-top:56px;">
  <div class="wrap" id="book-detail" data-book-id="${esc(b.id)}">${bookDetailStatic(b)}
  </div>
</section>

${siteFooterHTML("../")}

${scripts.map((s) => `<script src="../${s}"></script>`).join("\n")}
</body>
</html>
`;
}

/* 지정한 칸 안을 채움. 처음엔 빈 <div id="X"></div>에 표식을 넣고, 다음부터는 표식 사이만 바꿈 */
function fillRegion(html, id, inner) {
  const start = `<!-- build:${id} -->`;
  const end = `<!-- /build:${id} -->`;
  const block = `${start}${inner}\n    ${end}`;
  const re = new RegExp(`${start}[\\s\\S]*?${end}`);
  if (re.test(html)) return html.replace(re, block);
  const empty = new RegExp(`(id="${id}"[^>]*>)\\s*(</(?:div|ul)>)`);
  if (empty.test(html)) return html.replace(empty, `$1${block}$2`);
  const list = new RegExp(`(<ul[^>]*id="${id}"[^>]*>)[\\s\\S]*?(</ul>)`); // 손으로 쓴 목록이 이미 있는 경우
  if (list.test(html)) return html.replace(list, `$1${block}$2`);
  throw new Error(`'${id}' 칸을 찾지 못했습니다.`);
}

/* ---------- 실행 ---------- */

// 1) 책 상세 쪽
const bookPageRel = BOOKS.map((b) => `books/${b.id}.html`);
const bookChanged = {};
BOOKS.forEach((b, i) => {
  bookChanged[b.id] = writeIfChanged(bookPageRel[i], bumpAssetVersions(bookPage(b)));
});

// 2) 홈
let home = indexHtml;
home = fillRegion(home, "published-books", homeNewReleases().map((b) => cardHTML(b, "")).join(""));
home = fillRegion(home, "featured-books", homeForthcoming().map((b) => cardHTML(b, "")).join(""));
writeIfChanged("index.html", bumpAssetVersions(replaceFooter(home)));

// 3) 도서목록
let list = rd("books.html");
const ordered = sortPublishedFirst(BOOKS);
{
  // 출간 / 출간 예정 경계에 구분 카드 (main.js의 bookDividerHTML과 같은 모양)
  const cards = ordered.map((b) => cardHTML(b, ""));
  const cut = ordered.findIndex((b) => !isPub(b));
  if (cut > 0) cards.splice(cut, 0, dividerHTML());
  list = fillRegion(list, "book-grid", cards.join(""));
}
list = fillRegion(
  list,
  "book-index-list",
  "\n      " +
    ordered
      .map((b) => `<li><a href="books/${b.id}.html">${plain(b.title)}</a>${isPub(b) ? " · 출간" : ""}</li>`)
      .join("\n      ")
);
const itemList = {
  "@context": "https://schema.org",
  "@type": "ItemList",
  name: "이성과 본질 도서목록",
  numberOfItems: ordered.length,
  itemListElement: ordered.map((b, i) => ({
    "@type": "ListItem",
    position: i + 1,
    url: `${SITE}/books/${b.id}.html`,
    name: plain(b.title)
  }))
};
list = list.replace(
  /<script type="application\/ld\+json">\s*\{[^<]*?"@type":\s*"ItemList"[\s\S]*?<\/script>/,
  `<script type="application/ld+json">\n${JSON.stringify(itemList, null, 1)}\n</script>`
);
writeIfChanged("books.html", bumpAssetVersions(replaceFooter(list)));

// 4) 나머지 쪽은 캐시 버전만
["author.html", "press.html", "contact.html", "book.html"].forEach((rel) => {
  if (exists(rel)) writeIfChanged(rel, bumpAssetVersions(replaceFooter(rd(rel))));
});

// 5) sitemap
const oldMap = exists("sitemap.xml") ? rd("sitemap.xml") : "";
const oldMod = {};
for (const m of oldMap.matchAll(/<loc>([^<]+)<\/loc><lastmod>([^<]+)<\/lastmod>/g)) oldMod[m[1]] = m[2];
const pages = [
  ["", "index.html", "1.0"],
  ["books.html", "books.html", "0.9"],
  ["author.html", "author.html", "0.8"],
  ["press.html", "press.html", "0.6"],
  ["contact.html", "contact.html", "0.5"],
  ...ordered.map((b) => [`books/${b.id}.html`, `books/${b.id}.html`, isPub(b) ? "0.8" : "0.6"])
];
const urls = pages.map(([loc, rel, pri]) => {
  const full = `${SITE}/${loc}`;
  const mod = changed.includes(rel) || !oldMod[full] ? TODAY : oldMod[full];
  return `  <url><loc>${full}</loc><lastmod>${mod}</lastmod><priority>${pri}</priority></url>`;
});
writeIfChanged(
  "sitemap.xml",
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`
);

// 보고
const noPreview = BOOKS.filter((b) => isPub(b) && !previewOf(b)).map((b) => plain(b.title));
console.log(`책 ${BOOKS.length}권 처리. 바뀐 파일 ${changed.length}개:`);
changed.forEach((f) => console.log("  " + f));
if (noPreview.length) console.log(`\n참고: 미리 읽기 원고가 없는 출간 도서 — ${noPreview.join(", ")}`);
