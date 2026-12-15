/* 이성과 본질 — 공통 스크립트
   책 내용을 고치려면 js/books-data.js 파일만 수정하면 됩니다.
   표지 이미지는 images/books/ 폴더에 넣고 books-data.js의 image 항목에 경로를 적습니다. */

/* 새 소식 표시 기간: 게시일(당일 포함)부터 며칠 동안 메뉴의 '소식' 옆 점과 글의 NEW 표시를 보일지 */
const NEWS_NEW_DAYS = 14;

document.addEventListener("DOMContentLoaded", () => {
  /* 로고 / 파비콘 적용 */
  if (typeof LOGO_ICON !== "undefined") {
    document.querySelectorAll(".site-logo").forEach((img) => (img.src = LOGO_ICON));
  }
  const favicon = document.getElementById("favicon-link");
  if (favicon) {
    favicon.href =
      typeof FAVICON_ICON !== "undefined"
        ? FAVICON_ICON
        : typeof LOGO_ICON !== "undefined"
        ? LOGO_ICON
        : favicon.href;
  }

  /* 모바일 내비게이션 토글 */
  const toggle = document.querySelector(".nav-toggle");
  const nav = document.querySelector(".main-nav");
  if (toggle && nav) {
    toggle.addEventListener("click", () => nav.classList.toggle("open"));
  }

  /* 홈 화면 — 신간 / 출간 예정 도서 렌더링 */
  const publishedEl = document.getElementById("published-books");
  const publishedSection = document.getElementById("published-section");
  if (publishedEl && typeof BOOKS !== "undefined") {
    const NEW_RELEASE_LIMIT = 4; // 신간: 출간일이 최근인 순으로 최대 4권
    const newReleaseTieOrder = ["hegel-myth"]; // 출간일이 같을 때 앞에 둘 책
    const tieRank = (x) => {
      const i = newReleaseTieOrder.indexOf(x.id);
      return i === -1 ? newReleaseTieOrder.length : i;
    };
    const published = BOOKS.filter(isPublished)
      .sort((a, b) => byPubDateDesc(a, b) || tieRank(a) - tieRank(b))
      .slice(0, NEW_RELEASE_LIMIT);
    if (published.length) {
      publishedEl.innerHTML = published.map(bookCardHTML).join("");
    } else if (publishedSection) {
      publishedSection.style.display = "none";
    }
  }

  const featuredEl = document.getElementById("featured-books");
  const featuredSection = document.getElementById("forthcoming-section");
  if (featuredEl && typeof BOOKS !== "undefined") {
    const featuredIds = ["platonist", "top-quark-hunt", "philosopher-manual", "scientist-aristotle", "physics-of-nonexistent-things", "essence-place", "sad-philosophy", "science-philosophy-world", "essence-backroad", "void-weight", "boundary-science", "essence-trial", "ai-thinking"]; // 홈 '출간 예정' 순서(앞 4권이 보임). 도서목록 forthcomingPriority와 같게 유지
    const featured = featuredIds
      .map((id) => BOOKS.find((b) => b.id === id))
      .filter((b) => b && !isPublished(b));
    const fill = BOOKS.filter((b) => !isPublished(b) && !featured.includes(b));
    while (featured.length < 4 && fill.length) featured.push(fill.shift());
    featured.length = Math.min(featured.length, 4);
    if (featured.length) {
      featuredEl.innerHTML = featured.map(bookCardHTML).join("");
    } else if (featuredSection) {
      featuredSection.style.display = "none";
    }
  }

  /* 도서목록 페이지 — 전체 렌더링 + 필터 + 보기 전환(진열형/목록형) */
  const gridEl = document.getElementById("book-grid");
  let currentList = typeof BOOKS !== "undefined" ? BOOKS : [];
  let viewMode = "grid";
  try {
    viewMode = localStorage.getItem("re_book_view") || "grid";
  } catch (e) {}

  if (gridEl && typeof BOOKS !== "undefined") {
    const viewBtns = document.querySelectorAll(".view-toggle button");
    if (viewBtns.length) {
      viewBtns.forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.view === viewMode);
        btn.addEventListener("click", () => {
          viewMode = btn.dataset.view;
          viewBtns.forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          try {
            localStorage.setItem("re_book_view", viewMode);
          } catch (e) {}
          renderGrid(currentList);
        });
      });
    }

    currentList = sortPublishedFirst(BOOKS);
    renderGrid(currentList);

    const filterBtns = document.querySelectorAll(".filter-bar button");
    filterBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        filterBtns.forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        const cat = btn.dataset.filter;
        const base =
          cat === "all"
            ? BOOKS
            : cat === "출간"
            ? BOOKS.filter(isPublished)
            : BOOKS.filter((b) => b.category === cat);
        currentList = sortPublishedFirst(base);
        renderGrid(currentList);
      });
    });
  }

  /* 소식 페이지 */
  const pressEl = document.getElementById("press-list");
  if (pressEl) renderPress(pressEl);

  /* 새 소식 표시 — 메뉴의 '소식' 옆 점, 모바일 메뉴 버튼의 점 */
  if (collectNewsItems().some((item) => isNewItem(item.date))) {
    document.querySelectorAll('.main-nav a[href$="press.html"]').forEach((a) => {
      if (a.querySelector(".nav-new")) return;
      a.insertAdjacentHTML("beforeend", '<span class="nav-new" aria-label="새 소식"></span>');
    });
    if (toggle) toggle.classList.add("has-new");
  }

  /* 도서 상세 페이지 — books/<id>.html (구 book.html?id=... 도 지원) */
  const detailEl = document.getElementById("book-detail");
  if (detailEl && typeof BOOKS !== "undefined") {
    renderBookDetail();
  }

  function renderGrid(list) {
    const isList = viewMode === "list";
    gridEl.className = isList ? "book-list" : "book-grid";
    gridEl.innerHTML = withBookDivider(list, isList ? bookRowHTML : bookCardHTML, isList);
    orientBookDividers();
  }

  /* 출간된 책과 출간 예정 책 사이에 구분 카드를 넣습니다(목록은 출간 → 예정 순으로 정렬돼 있음).
     한쪽만 있으면(예: '출간 도서' 필터) 넣지 않습니다. */
  function withBookDivider(list, itemHTML, isList) {
    const cut = list.findIndex((b) => !isPublished(b));
    const items = list.map(itemHTML);
    if (cut > 0) items.splice(cut, 0, bookDividerHTML(isList));
    return items.join("");
  }

  function bookDividerHTML(isList) {
    const prev = isList ? "↑" : "←";
    const next = isList ? "↓" : "→";
    return `
      <div class="book-divider${isList ? " is-row" : ""}" role="separator" aria-label="여기까지 출간된 책, 여기부터 출간 예정인 책">
        <div class="book-divider-inner">
          <span class="bd-prev"><span class="bd-arrow" aria-hidden="true">${prev}</span>출간된 책</span>
          <span class="bd-rule" aria-hidden="true"></span>
          <span class="bd-next">출간 예정<span class="bd-arrow" aria-hidden="true">${next}</span></span>
        </div>
      </div>`;
  }

  /* 진열형에서 구분 카드의 화살표 방향: 이웃 카드가 같은 줄에 있으면 ←/→,
     다른 줄(위·아래)에 있으면 ↑/↓. 휴대폰처럼 한 줄에 하나씩 쌓이면 자연히 ↑/↓가 됩니다. */
  function orientBookDividers() {
    document.querySelectorAll(".book-grid .book-divider").forEach((d) => {
      const top = d.getBoundingClientRect().top;
      const sameRow = (el) => el && Math.abs(el.getBoundingClientRect().top - top) < 2;
      const arrows = d.querySelectorAll(".bd-arrow");
      if (arrows[0]) arrows[0].textContent = sameRow(d.previousElementSibling) ? "←" : "↑";
      if (arrows[1]) arrows[1].textContent = sameRow(d.nextElementSibling) ? "→" : "↓";
    });
  }

  if (gridEl) {
    let resizeTimer;
    window.addEventListener("resize", () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(orientBookDividers, 120);
    });
  }

  function coverSrc(b) {
    const p = b.image
      ? b.image
      : typeof BOOK_IMAGES !== "undefined" && BOOK_IMAGES[b.id]
      ? BOOK_IMAGES[b.id]
      : "";
    if (!p || /^(https?:|\/)/.test(p)) return p;
    /* 서버에 올린 상태에서는 사이트 루트 기준 절대경로,
       폴더에서 파일을 그냥 열어 볼 때(file://)는 상대경로를 씁니다.
       올리기 전에 로컬에서 확인할 때도 표지가 보이도록 하기 위한 처리입니다. */
    if (location.protocol === "file:") {
      return /\/books\//.test(location.pathname) ? "../" + p : p;
    }
    return "/" + p;
  }

  /* ---------- 출간 / 서점 ---------- */

  function storeList(b) {
    if (!b || !b.stores || typeof STORES === "undefined") return [];
    return STORES.filter((s) => (b.stores[s.key] || "").trim()).map((s) => ({
      key: s.key,
      label: s.label,
      url: b.stores[s.key].trim()
    }));
  }

  function isPublished(b) {
    return !!(b && b.published);
  }

  function statusLabel(b) {
  return isPublished(b) ? "출간" : "출간 예정";
  }

  function formatDate(value) {
    if (!value) return "";
    const parts = String(value).split("-");
    if (parts.length !== 3) return value;
    return `${parts[0]}. ${Number(parts[1])}. ${Number(parts[2])}`;
  }

  function byPubDateDesc(a, b) {
    return String(b.pubDate || "").localeCompare(String(a.pubDate || ""));
  }

  function sortPublishedFirst(list) {
    const pub = list.filter(isPublished).sort(byPubDateDesc);
    // 도서목록 '출간 예정' 순서 (홈의 featuredIds와 같게 유지)
    const forthcomingPriority = ["platonist", "top-quark-hunt", "philosopher-manual", "scientist-aristotle", "physics-of-nonexistent-things", "essence-place", "sad-philosophy", "science-philosophy-world", "essence-backroad", "void-weight", "boundary-science", "essence-trial", "ai-thinking"];
    const rest = list
      .filter((b) => !isPublished(b))
      .sort((a, b) => {
        const aRank = forthcomingPriority.indexOf(a.id);
        const bRank = forthcomingPriority.indexOf(b.id);
        if (aRank === -1 && bRank === -1) return 0;
        if (aRank === -1) return 1;
        if (bRank === -1) return -1;
        return aRank - bRank;
      });
    return pub.concat(rest);
  }

  function buyButtonHTML(b, variant) {
    const stores = storeList(b);
    if (!stores.length) return "";
    const cls = variant === "solid" ? "btn solid buy-btn" : "btn buy-btn";
    const count = stores.length > 1 ? `<span class="buy-count">${stores.length}</span>` : "";
    return `<button type="button" class="${cls}" data-buy="${b.id}">구매하기${count}</button>`;
  }

  function bookCardHTML(b) {
    return `
      <article class="book-card${isPublished(b) ? " is-published" : ""}">
        <a class="book-card-link" href="books/${b.id}.html">
          <div class="cover">
            <img src="${coverSrc(b)}" alt="${b.title} 표지" loading="lazy">
          </div>
          <div class="meta">
            <div class="status">${statusLabel(b)}</div>
            <h3>${b.title}</h3>
            <div class="subtitle">${b.subtitle}</div>
            <p class="desc">${b.desc}</p>
          </div>
        </a>
      </article>`;
  }

  function bookRowHTML(b) {
    return `
      <article class="book-row${isPublished(b) ? " is-published" : ""}">
        <a class="book-row-link" href="books/${b.id}.html">
          <div class="cover">
            <img src="${coverSrc(b)}" alt="${b.title} 표지" loading="lazy">
          </div>
          <div class="info">
            <div class="status">${statusLabel(b)}</div>
            <h3>${b.title}</h3>
            <div class="subtitle">${b.subtitle}</div>
            <p class="desc">${b.desc}</p>
          </div>
        </a>
      </article>`;
  }

  /* ---------- 구매하기 모달 ---------- */

  function ensureStoreModal() {
    let modal = document.getElementById("store-modal");
    if (modal) return modal;
    modal = document.createElement("div");
    modal.id = "store-modal";
    modal.className = "store-modal";
    modal.setAttribute("aria-hidden", "true");
    modal.innerHTML = `
      <div class="store-backdrop" data-store-close></div>
      <div class="store-panel" role="dialog" aria-modal="true" aria-labelledby="store-modal-title">
        <button type="button" class="store-close" data-store-close aria-label="닫기">×</button>
        <span class="store-kicker">전자책 구매</span>
        <h3 id="store-modal-title"></h3>
        <p class="store-sub"></p>
        <div class="store-links"></div>
        <p class="store-note">서점을 선택하시면 해당 서점의 상품 페이지가 새 창으로 열립니다.</p>
      </div>`;
    document.body.appendChild(modal);
    modal.querySelectorAll("[data-store-close]").forEach((el) => {
      el.addEventListener("click", closeStoreModal);
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && modal.classList.contains("open")) closeStoreModal();
    });
    return modal;
  }

  function openStoreModal(b) {
    const stores = storeList(b);
    if (!stores.length) return;
    const modal = ensureStoreModal();
    modal.querySelector("#store-modal-title").textContent = b.title;
    modal.querySelector(".store-sub").textContent = b.subtitle || "";
    modal.querySelector(".store-links").innerHTML = stores
      .map(
        (s) =>
          `<a class="store-link" href="${s.url}" target="_blank" rel="noopener noreferrer"><span>${s.label}</span><em>바로가기 →</em></a>`
      )
      .join("");
    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
    document.body.classList.add("preview-lock");
    const first = modal.querySelector(".store-link");
    if (first) first.focus();
  }

  function closeStoreModal() {
    const modal = document.getElementById("store-modal");
    if (!modal) return;
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
    document.body.classList.remove("preview-lock");
  }

  document.addEventListener("click", (event) => {
    const trigger = event.target.closest("[data-buy]");
    if (!trigger || typeof BOOKS === "undefined") return;
    event.preventDefault();
    const book = BOOKS.find((b) => b.id === trigger.getAttribute("data-buy"));
    if (book) openStoreModal(book);
  });

  /* ---------- 소식 ---------- */

  function isNewItem(value) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ""));
    if (!m) return false;
    const posted = new Date(+m[1], +m[2] - 1, +m[3]);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const days = Math.round((today - posted) / 86400000);
    return days >= 0 && days < NEWS_NEW_DAYS;
  }

  /* 제목 끝 글자에 받침이 있으면 '이', 없으면 '가'. 한글이 아니면 '이(가)' */
  function subjectParticle(word) {
    const code = String(word || "").trim().slice(-1).charCodeAt(0) - 0xac00;
    if (isNaN(code) || code < 0 || code > 11171) return "이(가)";
    return code % 28 ? "이" : "가";
  }

  function collectNewsItems() {
    const manual = typeof PRESS_ITEMS !== "undefined" ? PRESS_ITEMS.slice() : [];
    /* 직접 쓴 '출간' 소식(type이 비었거나 "출간")만 그 책의 자동 출간 알림을 대신합니다.
       집필 노트처럼 다른 분류의 소식은 bookId가 있어도 출간 알림을 가리지 않습니다. */
    const covered = new Set(
      manual.filter((item) => item.bookId && (!item.type || item.type === "출간")).map((item) => item.bookId)
    );
    const auto =
      typeof BOOKS === "undefined"
        ? []
        : BOOKS.filter(isPublished)
            .filter((b) => !covered.has(b.id))
            .map((b) => ({
              auto: true,
              type: "출간",
              bookId: b.id,
              date: b.pubDate || "",
              title: `『${b.title}』 전자책 출간`,
              /* 첫 문단: 출간 알림 한 문장, 둘째 문단: 책 정보의 짧은 소개(desc) */
              body: [
                `신간 『${b.title}』${b.subtitle ? `(부제: ${b.subtitle})` : ""}${subjectParticle(b.title)} 전자책으로 출간되었습니다.`,
                b.desc || ""
              ].filter(Boolean)
            }));

    return manual
      .concat(auto)
      .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  }

  function renderPress(container) {
    const items = collectNewsItems();

    if (!items.length) {
      container.innerHTML = `
        <div class="empty-state">
          <h3>준비 중입니다</h3>
          <p>이성과 본질의 첫 책들이 출간되면 이 페이지에 관련 소식을 순서대로 업데이트할 예정입니다.</p>
        </div>`;
      return;
    }

    /* 소식 페이지는 두 구역으로 나뉩니다.
       · 위: 직접 쓴 소식(js/press-data.js) — 글 전체를 크게 보여 줍니다.
       · 아래: 출간 기록 — 책 정보에서 자동으로 만든 출간 알림을 두 줄 카드로 모읍니다.
       맨 위 분류 단추는 소식에 적힌 type(기획, 집필 노트, 강연·행사, 언론 …)에서 자동으로 만들어집니다.
       표지와 서점 단추는 도서 상세 페이지에만 두고, 책 관련 소식에는 '도서 상세 보기' 링크만 붙입니다. */
    const typeOf = (item) => item.type || (item.bookId ? "출간" : "소식");
    const ORDER = ["기획", "집필 노트", "강연·행사", "언론", "소식", "출간"];
    const types = Array.from(new Set(items.map(typeOf))).sort((a, b) => {
      const ia = ORDER.indexOf(a), ib = ORDER.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });

    const dateLine = (item) =>
      `<div class="date">${formatDate(item.date)}${isNewItem(item.date) ? '<span class="news-new">NEW</span>' : ""}${
        item.auto ? "" : `<span class="news-type">${typeOf(item)}</span>`
      }</div>`;
    const figureHTML = (p) =>
      `<figure class="press-figure"><img src="${p.image}" alt="${p.alt || ""}" loading="lazy">${
        p.caption ? `<figcaption>${p.caption}</figcaption>` : ""
      }</figure>`;
    /* { images: [그림, 그림] } 은 그림 여러 장을 한 줄에 나란히 놓습니다(표지 비교 등). */
    const bodyHTML = (item) =>
      (Array.isArray(item.body) ? item.body : [item.body])
        .map((p) =>
          p && typeof p === "object" && Array.isArray(p.images)
            ? `<div class="press-figures">${p.images.map(figureHTML).join("")}</div>`
            : p && typeof p === "object" && p.image
            ? figureHTML(p)
            : `<p>${p}</p>`
        )
        .join("");
    const moreLink = (item) => {
      const book = typeof BOOKS !== "undefined" ? BOOKS.find((b) => b.id === item.bookId) : null;
      return book ? `<a class="press-more" href="books/${book.id}.html">도서 상세 보기 →</a>` : "";
    };

    const featureHTML = (item) => `
          <article class="press-item" data-type="${typeOf(item)}">
            <div class="press-body">
              ${dateLine(item)}
              <h3>${item.title}</h3>
              ${bodyHTML(item)}
              ${moreLink(item)}
            </div>
          </article>`;
    const recordHTML = (item) => `
          <article class="release-item" data-type="${typeOf(item)}">
            ${dateLine(item)}
            <h3>${item.title}</h3>
            ${bodyHTML(item)}
            ${moreLink(item)}
          </article>`;

    const feed = items.filter((item) => !item.auto);
    const records = items.filter((item) => item.auto);

    container.innerHTML = `
      ${
        types.length > 1
          ? `<div class="filter-bar press-filter">${["전체"]
              .concat(types)
              .map((t, i) => `<button type="button" data-filter="${i ? t : "all"}"${i ? "" : ' class="active"'}>${t}</button>`)
              .join("")}</div>`
          : ""
      }
      <div class="news-feed">${feed.map(featureHTML).join("")}</div>
      ${
        records.length
          ? `<section class="release-log">
              <h2 class="news-section-title">출간 기록</h2>
              <div class="release-grid">${records.map(recordHTML).join("")}</div>
            </section>`
          : ""
      }`;

    /* 분류 단추: 고른 분류의 소식만 남기고, 비는 구역은 통째로 감춥니다. */
    const feedEl = container.querySelector(".news-feed");
    const logEl = container.querySelector(".release-log");
    const apply = (filter) => {
      container.querySelectorAll("[data-type]").forEach((el) => {
        el.hidden = filter !== "all" && el.dataset.type !== filter;
      });
      feedEl.hidden = !feedEl.querySelector("[data-type]:not([hidden])");
      if (logEl) logEl.hidden = !logEl.querySelector("[data-type]:not([hidden])");
    };
    container.querySelectorAll(".press-filter button").forEach((btn) => {
      btn.addEventListener("click", () => {
        container.querySelectorAll(".press-filter button").forEach((b) => b.classList.toggle("active", b === btn));
        apply(btn.dataset.filter);
      });
    });
    apply("all");
  }

  function renderBookDetail() {
    const params = new URLSearchParams(location.search);
    const id = params.get("id") || detailEl.getAttribute("data-book-id");
    const b = BOOKS.find((x) => x.id === id);

    if (!b) {
      detailEl.innerHTML = `
        <div class="empty-state">
          <h3>책을 찾을 수 없습니다</h3>
          <p>주소가 올바른지 확인해주시거나, 도서목록에서 다시 선택해주세요.</p>
        </div>
        <div style="text-align:center; margin-top:32px;">
          <a href="/books.html" class="btn">도서목록으로 돌아가기</a>
        </div>`;
      document.title = "도서를 찾을 수 없습니다 | 이성과 본질";
      return;
    }

    document.title = `${b.title} | 이성과 본질`;

    const tocHTML = (b.toc || [])
      .map((section) => {
        const chapters = section.chapters || [];
        const list = chapters.length
          ? `<ul class="toc-list">${chapters.map((c) => `<li>${c}</li>`).join("")}</ul>`
          : "";
        return `<div class="toc-part">${section.part ? `<h3 class="toc-part-title">${section.part}</h3>` : ""}${list}</div>`;
      })
      .join("");
    const previewPages = buildPreviewPages(b);

    detailEl.innerHTML = `
      <div class="detail-top">
        <div class="detail-cover">
          <img src="${coverSrc(b)}" alt="${b.title} 표지" id="cover-zoom-trigger" tabindex="0" role="button" aria-label="표지 원본 크기로 보기">
        </div>
        <div class="detail-info">
          <span class="pill">${b.category}</span>
          <div class="status" style="margin-top:14px;">${statusLabel(b)}${
      isPublished(b) && b.pubDate ? ` · ${formatDate(b.pubDate)}` : ""
    }</div>
          <h1>${b.title}</h1>
          <div class="subtitle">${b.subtitle}</div>
          ${b.headline ? `<p class="headline" style="font-family:'Noto Serif KR',serif;font-weight:700;font-size:1.25rem;line-height:1.6;color:#B5462B;margin:18px 0 10px;">${b.headline}</p>` : ""}
          <p class="desc">${b.desc}</p>
          ${
            b.noPreview
              ? ""
              : `<div class="detail-actions">
            <button type="button" class="btn preview-open" id="preview-open">책 미리보기</button>
          </div>`
          }
          ${
            storeList(b).length
              ? `<div class="detail-stores">
                   <span class="detail-stores-label">구매처</span>
                   ${storeList(b)
                     .map(
                       (s) =>
                         `<a href="${s.url}" target="_blank" rel="noopener noreferrer">${s.label}</a>`
                     )
                     .join("")}
                 </div>`
              : ""
          }
        </div>
      </div>

      <div class="detail-sections">
        <section class="detail-section">
          <h2>${isPublished(b) || b.tocFinal ? "책 소개" : "기획 의도"}</h2>
          ${parasHTML(b.intent)}
        </section>

        <section class="detail-section">
          <h2>예상 독자</h2>
          ${parasHTML(b.audience)}
        </section>
${keyPointsHTML(b)}
        <section class="detail-section">
          <h2>${isPublished(b) || b.tocFinal ? "목차" : "목차(안)"}</h2>
          ${
            tocHTML
              ? `${tocHTML}${
                  isPublished(b) || b.tocFinal
                    ? ""
                    : `<p class="toc-note">* ${b.tocNote || "목차는 출간 전 최종 확정될 수 있습니다."}</p>`
                }`
              : `<p>목차는 출간 준비 중 순차적으로 공개됩니다.</p>`
          }
        </section>
      </div>

      <div style="text-align:center; margin-top:56px;">
        <a href="/books.html" class="btn">← 도서목록으로 돌아가기</a>
      </div>

      <div class="cover-lightbox" id="cover-lightbox" aria-hidden="true">
        <div class="cover-lightbox-backdrop" data-cover-close></div>
        <div class="cover-lightbox-inner">
          <button type="button" class="cover-lightbox-close" data-cover-close aria-label="닫기">×</button>
          <img src="${coverSrc(b)}" alt="${b.title} 표지 원본" data-cover-close>
        </div>
      </div>

      <div class="preview-modal" id="preview-modal" aria-hidden="true">
        <div class="preview-backdrop" data-preview-close></div>
        <section class="preview-reader" role="dialog" aria-modal="true" aria-labelledby="preview-title">
          <header class="preview-header">
            <div>
              <span class="preview-kicker">BOOK PREVIEW</span>
              <h2 id="preview-title">${b.title}</h2>
            </div>
            <div class="preview-tools">
              <button type="button" class="preview-tool" id="preview-font-down" aria-label="글자 작게">가−</button>
              <button type="button" class="preview-tool" id="preview-font-up" aria-label="글자 크게">가+</button>
              <button type="button" class="preview-close" data-preview-close aria-label="미리보기 닫기">×</button>
            </div>
          </header>
          <div class="preview-body">
            <aside class="preview-book">
              <img src="${coverSrc(b)}" alt="${b.title} 표지">
              <strong>${b.title}</strong>
              <span>${b.subtitle}</span>
            </aside>
            <article class="preview-page" id="preview-page" tabindex="0"></article>
          </div>
          <footer class="preview-footer">
            <button type="button" class="preview-nav" id="preview-prev">← 이전</button>
            <span id="preview-progress" aria-live="polite"></span>
            <button type="button" class="preview-nav" id="preview-next">다음 →</button>
          </footer>
        </section>
      </div>`;

    setupPreview(previewPages);
    setupCoverZoom();
  }

  function setupCoverZoom() {
    const trigger = document.getElementById("cover-zoom-trigger");
    const lightbox = document.getElementById("cover-lightbox");
    if (!trigger || !lightbox) return;

    const openLightbox = () => {
      lightbox.classList.add("open");
      lightbox.setAttribute("aria-hidden", "false");
      document.body.classList.add("preview-lock");
    };
    const closeLightbox = () => {
      lightbox.classList.remove("open");
      lightbox.setAttribute("aria-hidden", "true");
      document.body.classList.remove("preview-lock");
      trigger.focus();
    };

    trigger.addEventListener("click", openLightbox);
    trigger.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openLightbox();
      }
    });
    lightbox.querySelectorAll("[data-cover-close]").forEach((el) => {
      el.addEventListener("click", closeLightbox);
    });
    document.addEventListener("keydown", (event) => {
      if (lightbox.classList.contains("open") && event.key === "Escape") closeLightbox();
    });
  }

  /* 상세 페이지 본문의 '미리 읽기' — 실제 원고 미리보기가 있는 책만.
     첫 쪽의 앞 세 문단을 보여 주고, 버튼을 누르면 미리보기 창이 열립니다.
     (tools/build-static.js의 excerptHTML과 같은 모양) */
  function excerptHTML(b) {
    const pv =
      typeof BOOK_PREVIEWS !== "undefined" && BOOK_PREVIEWS[b.id] ? BOOK_PREVIEWS[b.id] : b.preview;
    if (!Array.isArray(pv) || !pv.length) return "";
    const first = pv[0];
    const paras = (first.paragraphs || []).slice(0, 3);
    return `
        <section class="detail-section excerpt-section" id="excerpt">
          <div class="excerpt-kicker">미리 읽기 · ${first.label || ""}</div>
          <h2>${first.title || b.title}</h2>
          <div class="excerpt-body">${paras.map((p) => `<p>${p}</p>`).join("")}</div>
          <p class="excerpt-more"><button type="button" class="btn" data-preview-more>이어서 읽기 · ${pv.length}쪽</button></p>
        </section>`;
  }

  /* 문자열 하나 또는 문단 배열 → <p> 여러 개 */
  function parasHTML(text) {
    const list = Array.isArray(text) ? text : [text || "준비 중입니다."];
    return list.map((p) => `<p>${p}</p>`).join("");
  }

  function keyPointsHTML(b) {
    const pts = b.keyPoints || [];
    if (!pts.length) return "";
    return `
        <section class="detail-section">
          <h2>핵심 요점</h2>
          <ul class="key-points">${pts.map((p) => `<li>${p}</li>`).join("")}</ul>
        </section>
`;
  }

  function buildPreviewPages(b) {
    const manuscriptPreview =
      typeof BOOK_PREVIEWS !== "undefined" && BOOK_PREVIEWS[b.id]
        ? BOOK_PREVIEWS[b.id]
        : b.preview;

    if (Array.isArray(manuscriptPreview) && manuscriptPreview.length) {
      return manuscriptPreview.map((item, index) => ({
        label: item.label || `미리보기 ${index + 1}`,
        title: item.title || b.title,
        html: (item.paragraphs || []).map((paragraph) => `<p>${paragraph}</p>`).join("")
      }));
    }

    const toc = b.toc || [];
    const firstSection = toc.find((section) => (section.chapters || []).length) || {};
    const sampleChapters = (firstSection.chapters || []).slice(0, 5);

    return [
      {
        label: "책을 열며",
        title: b.subtitle || b.title,
        html: `
          <p class="preview-lead">${b.desc}</p>
          ${Array.isArray(b.intent) ? parasHTML(b.intent) : `<p>${b.intent || "이 책의 미리보기 원고는 출간 준비와 함께 순차적으로 공개됩니다."}</p>`}
          <p class="preview-note">이 미리보기는 출간 전 편집 과정에 따라 달라질 수 있습니다.</p>`
      },
      {
        label: "이 책의 독자",
        title: "이런 독자에게 권합니다",
        html: `
          <p>${b.audience || "이 책의 주제에 관심 있는 모든 독자를 위한 교양서입니다."}</p>
          <blockquote>${b.desc}</blockquote>`
      },
      {
        label: "목차 미리보기",
        title: firstSection.part || "차례",
        html: sampleChapters.length
          ? `<ol>${sampleChapters.map((chapter) => `<li>${chapter}</li>`).join("")}</ol>
             <p class="preview-note">전체 목차는 상세 페이지 아래에서 확인할 수 있습니다.</p>`
          : `<p>목차는 출간 준비 중 순차적으로 공개됩니다.</p>`
      }
    ];
  }

  function setupPreview(pages) {
    const modal = document.getElementById("preview-modal");
    const openButton = document.getElementById("preview-open");
    const page = document.getElementById("preview-page");
    const progress = document.getElementById("preview-progress");
    const prev = document.getElementById("preview-prev");
    const next = document.getElementById("preview-next");
    const fontDown = document.getElementById("preview-font-down");
    const fontUp = document.getElementById("preview-font-up");
    let pageIndex = 0;
    let fontScale = 1;

    if (!modal || !openButton || !page) return;

    const renderPage = () => {
      const current = pages[pageIndex];
      page.innerHTML = `
        <span class="preview-page-label">${current.label}</span>
        <h3>${current.title}</h3>
        <div class="preview-copy">${current.html}</div>`;
      page.style.setProperty("--preview-font-scale", fontScale);
      progress.textContent = `${pageIndex + 1} / ${pages.length}`;
      prev.disabled = pageIndex === 0;
      next.disabled = pageIndex === pages.length - 1;
      page.scrollTop = 0;
    };

    const openPreview = () => {
      modal.classList.add("open");
      modal.setAttribute("aria-hidden", "false");
      document.body.classList.add("preview-lock");
      renderPage();
      page.focus();
    };

    const closePreview = () => {
      modal.classList.remove("open");
      modal.setAttribute("aria-hidden", "true");
      document.body.classList.remove("preview-lock");
      openButton.focus();
    };

    openButton.addEventListener("click", openPreview);
    document.querySelectorAll("[data-preview-more]").forEach((button) => {
      button.addEventListener("click", () => {
        pageIndex = 0;
        openPreview();
      });
    });
    modal.querySelectorAll("[data-preview-close]").forEach((button) => {
      button.addEventListener("click", closePreview);
    });
    prev.addEventListener("click", () => {
      if (pageIndex > 0) {
        pageIndex -= 1;
        renderPage();
      }
    });
    next.addEventListener("click", () => {
      if (pageIndex < pages.length - 1) {
        pageIndex += 1;
        renderPage();
      }
    });
    fontDown.addEventListener("click", () => {
      fontScale = Math.max(0.85, +(fontScale - 0.1).toFixed(2));
      renderPage();
    });
    fontUp.addEventListener("click", () => {
      fontScale = Math.min(1.4, +(fontScale + 0.1).toFixed(2));
      renderPage();
    });
    document.addEventListener("keydown", (event) => {
      if (!modal.classList.contains("open")) return;
      if (event.key === "Escape") closePreview();
      if (event.key === "ArrowLeft" && pageIndex > 0) {
        pageIndex -= 1;
        renderPage();
      }
      if (event.key === "ArrowRight" && pageIndex < pages.length - 1) {
        pageIndex += 1;
        renderPage();
      }
    });
  }
});
