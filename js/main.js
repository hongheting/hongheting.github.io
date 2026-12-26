/**
 * 根据 content.js 渲染页面各区块
 */
(function () {
  const C = window.SITE_CONTENT;
  if (!C) {
    console.error("SITE_CONTENT not loaded; check js/content.js");
    return;
  }

  function el(id) {
    return document.getElementById(id);
  }

  function text(node, value) {
    if (node) node.textContent = value || "";
  }

  function setHref(node, url, fallbackDisabled) {
    if (!node) return;
    if (url) {
      node.href = url;
      node.hidden = false;
      node.removeAttribute("aria-disabled");
      node.classList.remove("is-disabled");
    } else if (fallbackDisabled) {
      // 没有链接时直接隐藏按钮，不再显示灰色不可用按钮
      node.hidden = true;
      node.href = "#";
      node.setAttribute("aria-disabled", "true");
      node.classList.add("is-disabled");
    }
  }

  function isLinkableDoi(value) {
    if (!value || typeof value !== "string") return false;
    const v = value.trim();
    if (!v || v === "待补充" || v === "TBD") return false;
    return /^https?:\/\//i.test(v) || /^10\.\d{4,}\//.test(v);
  }

  function isPending(value) {
    const v = (value || "").trim();
    return !v || v === "待补充" || v === "TBD";
  }

  // Expandable lists (patents / talks / awards): hidden items stay in the DOM
  // so deep links keep working; a hash targeting a hidden item expands it.
  const expanders = [];
  function setupShowAll(opts) {
    // opts: items (elements), visible (count), totalLabel, mount (element), extra (elements toggled with the rest)
    const items = opts.items || [];
    const extra = opts.extra || [];
    if (!opts.mount || items.length <= opts.visible) return null;
    let expanded = false;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn show-all-btn";
    btn.setAttribute("aria-expanded", "false");
    function apply() {
      items.forEach(function (item, i) {
        item.hidden = !expanded && i >= opts.visible;
      });
      extra.forEach(function (node) {
        node.hidden = !expanded;
      });
      btn.setAttribute("aria-expanded", expanded ? "true" : "false");
      btn.textContent = expanded ? "Show fewer" : opts.totalLabel;
    }
    btn.addEventListener("click", function () {
      var collapsing = expanded;
      if (!collapsing) {
        expanded = true;
        apply();
        return;
      }
      // Collapse synchronously and compensate in the same frame.
      // The old code compensated inside requestAnimationFrame: by then
      // the browser's scroll anchoring had already (partially) adjusted
      // scrollY for the removed height, so the measured delta was wrong
      // (double compensation), and behavior:"instant" is not supported
      // everywhere — where it falls back to the CSS scroll-behavior:
      // smooth, the animated scrollBy fought the anchoring adjustment
      // and the button ended up above the viewport.
      var prevTop = btn.getBoundingClientRect().top;
      var root = document.documentElement;
      var prevAnchor = document.body ? document.body.style.overflowAnchor : "";
      var prevBehavior = root.style.scrollBehavior;
      // Suppress scroll anchoring so only our compensation moves scrollY.
      if (document.body) document.body.style.overflowAnchor = "none";
      expanded = false;
      apply();
      // Force layout, then restore the button's viewport position.
      var delta = btn.getBoundingClientRect().top - prevTop;
      if (Math.abs(delta) > 1) {
        root.style.scrollBehavior = "auto";
        try {
          window.scrollBy({ top: delta, behavior: "instant" });
        } catch (e) {
          window.scrollBy(0, delta);
        }
        root.style.scrollBehavior = prevBehavior;
      }
      btn.focus({ preventScroll: true });
      // Re-enable anchoring after the next paint, once layout is stable.
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          if (document.body) document.body.style.overflowAnchor = prevAnchor;
        });
      });
    });
    opts.mount.appendChild(btn);
    apply();
    const api = {
      expand: function () {
        if (!expanded) {
          expanded = true;
          apply();
        }
      },
      contains: function (node) {
        return items.some(function (item) {
          return item === node || item.contains(node);
        }) || extra.some(function (n) {
          return n === node || n.contains(node);
        });
      },
    };
    expanders.push(api);
    return api;
  }

  function revealHashTarget(instant) {
    if (!location.hash || location.hash.length < 2) return;
    let target = null;
    try {
      target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    } catch (e) {
      target = null;
    }
    if (!target) return;
    expanders.forEach(function (api) {
      if (api.contains(target)) api.expand();
    });
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: reduce || instant ? "auto" : "smooth", block: "start" });
  }

  // Render an author string, bolding Hong Heting / Hong, H. and appending
  // equal-contribution (†) / corresponding-author (*) marks with aria text.
  function renderAuthors(node, authors, marks) {
    const text = authors || "";
    const tokens = [];
    const patterns = ["Heting Hong", "Hong, H."];
    Object.keys(marks || {}).forEach(function (name) {
      if (patterns.indexOf(name) === -1) patterns.push(name);
    });
    patterns.sort(function (a, b) { return b.length - a.length; });
    let rest = text;
    while (rest) {
      let best = null;
      patterns.forEach(function (name) {
        const idx = rest.indexOf(name);
        if (idx !== -1 && (!best || idx < best.idx)) best = { name: name, idx: idx };
      });
      if (!best) {
        tokens.push({ text: rest });
        break;
      }
      if (best.idx > 0) tokens.push({ text: rest.slice(0, best.idx) });
      tokens.push({ text: best.name, name: best.name });
      rest = rest.slice(best.idx + best.name.length);
    }
    tokens.forEach(function (tok) {
      if (!tok.name) {
        node.appendChild(document.createTextNode(tok.text));
        return;
      }
      const isSelf = tok.name === "Heting Hong" || tok.name === "Hong, H.";
      const nameNode = isSelf ? document.createElement("strong") : document.createElement("span");
      nameNode.textContent = tok.text;
      node.appendChild(nameNode);
      const mark = marks && marks[tok.name];
      if (mark) {
        const sup = document.createElement("sup");
        sup.setAttribute("aria-hidden", "true");
        sup.textContent = mark === "equal" ? "†" : "*";
        node.appendChild(sup);
        const sr = document.createElement("span");
        sr.className = "sr-only";
        sr.textContent = mark === "equal" ? " (equal contribution)" : " (corresponding author)";
        node.appendChild(sr);
      }
    });
  }

  function normalizeTalkPhotos(item) {
    const list = [];
    function add(src, caption) {
      const path = (src || "").trim();
      if (!path) return;
      for (let i = 0; i < list.length; i++) {
        if (list[i].src === path) {
          if (!list[i].alt && caption) list[i].alt = caption;
          return;
        }
      }
      list.push({ src: path, alt: caption || "" });
    }
    if (Array.isArray(item.photos)) {
      item.photos.forEach(function (photo) {
        if (typeof photo === "string") add(photo, "");
        else if (photo && typeof photo === "object") add(photo.src, photo.alt || photo.caption || "");
      });
    }
    if (item.photo) {
      let idx = -1;
      for (let i = 0; i < list.length; i++) {
        if (list[i].src === item.photo) {
          idx = i;
          break;
        }
      }
      const coverCaption = item.photoAlt || item.photoCaption || "";
      if (idx === -1) {
        list.unshift({ src: item.photo, alt: coverCaption });
      } else {
        const cover = list.splice(idx, 1)[0];
        if (!cover.alt && coverCaption) cover.alt = coverCaption;
        list.unshift(cover);
      }
    }
    return list;
  }

  function talkAlt(item, photo) {
    if (photo && photo.alt) return photo.alt;
    if (photo && photo.caption) return photo.caption;
    const bits = [item.nameZh || "Conference"];
    if (item.type) bits.push(item.type);
    return bits.join(" ");
  }

  // —— Nav "More" menu (keyboard accessible) ——
  (function () {
    const btn = el("nav-more-btn");
    const menu = el("nav-more-menu");
    if (!btn || !menu) return;
    const links = Array.prototype.slice.call(menu.querySelectorAll("a"));
    function isOpen() { return !menu.hidden; }
    function open(focusFirst) {
      menu.hidden = false;
      btn.setAttribute("aria-expanded", "true");
      if (focusFirst && links.length) links[0].focus();
    }
    function close(returnFocus) {
      menu.hidden = true;
      btn.setAttribute("aria-expanded", "false");
      if (returnFocus) btn.focus();
    }
    btn.addEventListener("click", function () {
      if (isOpen()) close(false); else open(false);
    });
    btn.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") { e.preventDefault(); open(true); }
      if (e.key === "Escape" && isOpen()) { e.preventDefault(); close(true); }
    });
    menu.addEventListener("keydown", function (e) {
      const i = links.indexOf(document.activeElement);
      if (e.key === "Escape") { e.preventDefault(); close(true); }
      else if (e.key === "ArrowDown") { e.preventDefault(); links[(i + 1) % links.length].focus(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); links[(i - 1 + links.length) % links.length].focus(); }
      else if (e.key === "Home") { e.preventDefault(); links[0].focus(); }
      else if (e.key === "End") { e.preventDefault(); links[links.length - 1].focus(); }
      else if (e.key === "Tab") { close(false); }
    });
    menu.addEventListener("click", function (e) {
      if (e.target.closest("a")) close(false);
    });
    document.addEventListener("click", function (e) {
      if (isOpen() && !e.target.closest(".nav-more")) close(false);
    });
  })();

  // —— Hero ——
  const avatar = el("avatar");
  if (avatar) {
    avatar.src = C.avatar || "assets/avatar-placeholder.svg";
    avatar.alt = C.nameZh || "Hong Heting";
  }
  text(el("name-zh"), C.nameZh);
  text(el("name-en"), C.nameEn);
  text(el("title-zh"), C.titleZh);
  text(el("title-en"), C.titleEn);
  text(el("tagline"), C.tagline);
  text(el("bio-zh"), C.bioZh);
  text(el("bio-en"), C.bioEn);
  text(el("nav-brand"), C.nameZh);
  const page = document.body && document.body.dataset.page;
  if (page === "tools") {
    document.title = "Research Tools · " + (C.nameZh || "Hong Heting");
  } else {
    document.title = (C.nameZh || "Hong Heting") + " · Academic Homepage";
  }

  // —— Featured research ——
  (function () {
    const box = el("featured-research");
    const f = C.featuredResearch;
    if (!box || !f || !f.text) return;
    el("featured-text").innerHTML = f.text.replace(/304L-10Cu/g, '<span class="nowrap">304L-10Cu</span>');
    const link = el("featured-link");
    if (link && f.url) {
      link.href = f.url;
      link.textContent = f.linkLabel || "Read the paper";
    }
    box.hidden = false;
  })();

  // —— Research ——
  const interestRoot = el("interest-list");
  if (interestRoot && Array.isArray(C.researchInterests)) {
    interestRoot.innerHTML = "";
    C.researchInterests.forEach(function (item) {
      const card = document.createElement("article");
      card.className = "interest-card";
      card.innerHTML =
        "<h3></h3><div class=\"en-label\"></div><p></p>";
      card.querySelector("h3").textContent = item.titleZh || "";
      card.querySelector(".en-label").textContent = item.titleEn || "";
      card.querySelector("p").textContent = item.descZh || "";
      if (item.link && item.link.href) {
        const more = document.createElement("p");
        more.className = "interest-link";
        const a = document.createElement("a");
        a.href = item.link.href;
        a.textContent = item.link.label || "Related work";
        if (/^https?:\/\//i.test(item.link.href)) {
          a.target = "_blank";
          a.rel = "noopener noreferrer";
        }
        more.appendChild(a);
        card.appendChild(more);
      }
      interestRoot.appendChild(card);
    });
  }

  // —— Projects ——
  function renderProjects(rootId, list) {
    const root = el(rootId);
    if (!root || !Array.isArray(list)) return;
    root.innerHTML = "";
    list.forEach(function (p) {
      const li = document.createElement("li");
      li.className = "pub-item";
      const title = document.createElement("p");
      title.className = "pub-title";
      title.textContent = p.title || "";
      li.appendChild(title);
      const meta = document.createElement("p");
      meta.className = "authors";
      const bits = [];
      if (p.program) bits.push(p.program);
      if (p.grant) bits.push("Grant No. " + p.grant);
      if (p.funding) bits.push("Funding: " + p.funding);
      meta.textContent = bits.join(" · ");
      li.appendChild(meta);
      root.appendChild(li);
    });
  }
  if (C.projects) {
    renderProjects("project-hosted-list", C.projects.hosted);
    renderProjects("project-participated-list", C.projects.participated);
  }

  // —— Publications ——
  const pubRoot = el("pub-list");
  if (pubRoot && Array.isArray(C.publications)) {
    pubRoot.innerHTML = "";
    C.publications.forEach(function (p) {
      const li = document.createElement("li");
      li.className = "pub-item";
      if (p.id) li.id = p.id;

      const year = document.createElement("div");
      year.className = "year";
      year.textContent = p.year || "";
      li.appendChild(year);

      const title = document.createElement("p");
      title.className = "pub-title";
      title.textContent = p.title || "";
      li.appendChild(title);

      const authors = document.createElement("p");
      authors.className = "authors";
      renderAuthors(authors, p.authors || "", p.marks);
      li.appendChild(authors);

      const venue = document.createElement("p");
      venue.className = "venue";
      venue.textContent = p.venue || "";
      li.appendChild(venue);

      const links = document.createElement("div");
      links.className = "pub-links";
      const seenUrls = {};
      function addPubLink(url, label) {
        if (!url) return;
        const key = String(url).trim().replace(/\/$/, "").toLowerCase();
        if (seenUrls[key]) return; // one link per final URL
        seenUrls[key] = true;
        const a = document.createElement("a");
        a.href = url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = label;
        links.appendChild(a);
      }
      if (p.doi) {
        if (isLinkableDoi(p.doi)) {
          const doi = p.doi.trim();
          const doiUrl = /^https?:\/\//i.test(doi) ? doi : "https://doi.org/" + doi;
          const doiLabel = /^https?:\/\//i.test(doi) ? "DOI" : "DOI: " + doi;
          addPubLink(doiUrl, doiLabel);
        } else {
          const span = document.createElement("span");
          span.className = "is-pending";
          span.textContent = "DOI: " + p.doi.trim();
          links.appendChild(span);
        }
      }
      addPubLink(p.pdf, "PDF");
      addPubLink(p.link, "Link");
      if (links.childNodes.length) li.appendChild(links);

      if (p.note) {
        const note = document.createElement("div");
        note.className = "pub-note";
        note.textContent = "※ " + p.note;
        li.appendChild(note);
      }

      pubRoot.appendChild(li);
    });
  }

  // —— Patents ——
  const patentRoot = el("patent-list");
  if (patentRoot && Array.isArray(C.patents)) {
    patentRoot.innerHTML = "";
    C.patents.forEach(function (p) {
      const li = document.createElement("li");
      li.className = "pub-item";

      const year = document.createElement("div");
      year.className = "year";
      year.textContent = (p.date || "").slice(0, 4);
      li.appendChild(year);

      const title = document.createElement("p");
      title.className = "pub-title";
      title.textContent = p.title || "";
      li.appendChild(title);

      const meta = document.createElement("p");
      meta.className = "authors";
      // Kind code in the number itself: A = application published, B/U/S = granted.
      const kind = (p.number || "").trim().slice(-1).toUpperCase();
      const status = kind === "A" ? "Application published" : "Granted";
      meta.appendChild(document.createTextNode("Chinese patent · " + status));
      if (p.number) {
        meta.appendChild(document.createTextNode(" · "));
        const link = typeof p.link === "string" ? p.link.trim() : "";
        if (/^https?:\/\//i.test(link)) {
          const a = document.createElement("a");
          a.href = link;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          a.textContent = p.number;
          meta.appendChild(a);
        } else {
          meta.appendChild(document.createTextNode(p.number));
        }
      }
      if (p.date) meta.appendChild(document.createTextNode(" · " + p.date));
      li.appendChild(meta);

      patentRoot.appendChild(li);
    });
    setupShowAll({
      items: Array.prototype.slice.call(patentRoot.children),
      visible: 3,
      totalLabel: "Show all " + C.patents.length + " patents",
      mount: el("patent-more"),
    });
  }

  // —— Conferences & talks ——
  const talkRoot = el("talk-list");
  if (talkRoot && Array.isArray(C.conferences)) {
    talkRoot.innerHTML = "";
    const academicList = document.createElement("div");
    academicList.className = "talk-list";
    const techWrap = document.createElement("div");
    const techHeading = document.createElement("h3");
    techHeading.className = "subsection-title";
    techHeading.textContent = "Tech events";
    const techList = document.createElement("div");
    techList.className = "talk-list";
    techWrap.appendChild(techHeading);
    techWrap.appendChild(techList);
    talkRoot.appendChild(academicList);
    talkRoot.appendChild(techWrap);
    const academicCards = [];
    C.conferences.forEach(function (item) {
      const card = document.createElement("article");
      card.className = "talk-card";
      if (item.id) card.id = "conf-" + item.id;
      const photos = normalizeTalkPhotos(item);

      if (!photos.length) {
        card.classList.add("talk-card--no-photo");
      } else {
        const media = document.createElement("div");
        media.className = "talk-media";

        const figure = document.createElement("figure");
        figure.className = "talk-photo";
        const img = document.createElement("img");
        img.alt = talkAlt(item, photos[0]);
        img.loading = "lazy"; img.decoding = "async"; img.width = 640; img.height = 480;
        figure.appendChild(img);

        const gallery = document.createElement("div");
        gallery.className = "talk-gallery";
        gallery.setAttribute("role", "group");
        gallery.setAttribute("aria-label", (item.nameZh || "Conference") + " photos");
        gallery.hidden = photos.length < 2;
        figure.appendChild(gallery);

        const cap = document.createElement("figcaption");
        cap.hidden = true;
        figure.appendChild(cap);
        media.appendChild(figure);
        card.appendChild(media);

        const failed = {};
        const thumbs = [];
        let active = 0;

        function availableCount() {
          let n = 0;
          for (let i = 0; i < photos.length; i++) if (!failed[i]) n++;
          return n;
        }

        function firstAvailable() {
          for (let i = 0; i < photos.length; i++) if (!failed[i]) return i;
          return -1;
        }

        function hideAllMedia() {
          media.hidden = true;
          card.classList.add("talk-card--no-photo");
        }

        function syncGallery() {
          if (media.hidden) return;
          gallery.hidden = availableCount() < 2;
        }

        function show(index) {
          if (failed[index] || !photos[index]) return;
          active = index;
          const photo = photos[index];
          img.alt = talkAlt(item, photo);
          if (img.getAttribute("src") !== photo.src) img.src = photo.src;
          cap.hidden = true;
          thumbs.forEach(function (btn, i) {
            const on = i === index;
            btn.classList.toggle("is-active", on);
            btn.setAttribute("aria-pressed", on ? "true" : "false");
          });
        }

        function markFailed(index) {
          if (failed[index]) return;
          failed[index] = true;
          if (thumbs[index]) thumbs[index].hidden = true;
          if (active === index) {
            const next = firstAvailable();
            if (next < 0) hideAllMedia();
            else show(next);
          }
          syncGallery();
        }

        img.addEventListener("error", function () {
          const src = img.getAttribute("src");
          for (let i = 0; i < photos.length; i++) {
            if (photos[i].src === src) {
              markFailed(i);
              return;
            }
          }
        });

        photos.forEach(function (photo, i) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "talk-thumb" + (i === 0 ? " is-active" : "");
          btn.setAttribute("aria-pressed", i === 0 ? "true" : "false");
          btn.setAttribute("aria-label", talkAlt(item, photo));
          const timg = document.createElement("img");
          timg.alt = ""; timg.loading = "lazy"; timg.decoding = "async"; timg.width = 96; timg.height = 72;
          timg.src = photo.src;
          timg.addEventListener("error", function () {
            markFailed(i);
          });
          btn.appendChild(timg);
          btn.addEventListener("click", function () {
            show(i);
          });
          thumbs.push(btn);
          gallery.appendChild(btn);
        });

        show(0);
      }

      const body = document.createElement("div");
      body.className = "talk-body";

      if (item.type) {
        const type = document.createElement("p");
        type.className = "talk-type";
        type.textContent = item.type;
        body.appendChild(type);
      }

      const name = document.createElement("p");
      name.className = "talk-name";
      name.textContent = item.nameZh || "";
      body.appendChild(name);

      if (item.nameEn) {
        const nameEn = document.createElement("p");
        nameEn.className = "talk-name-en";
        nameEn.textContent = item.nameEn;
        body.appendChild(nameEn);
      }

      if (item.titleZh) {
        const title = document.createElement("h3");
        title.className = "talk-title";
        title.textContent = item.titleZh;
        body.appendChild(title);
      }

      if (item.titleEn) {
        const titleEn = document.createElement("p");
        titleEn.className = "talk-title-en";
        titleEn.textContent = item.titleEn;
        body.appendChild(titleEn);
      }

      if (item.summary) {
        const summary = document.createElement("p");
        summary.className = "talk-summary";
        summary.textContent = item.summary;
        body.appendChild(summary);
      }

      const facts = document.createElement("dl");
      facts.className = "talk-facts";
      [
        ["Date", item.date],
        ["Location", item.location],
      ].forEach(function (pair) {
        // 日期/地点为空时不显示该行，不再显示「待补充」
        if (isPending(pair[1])) return;
        const row = document.createElement("div");
        const dt = document.createElement("dt");
        dt.textContent = pair[0];
        const dd = document.createElement("dd");
        dd.textContent = String(pair[1]).trim();
        row.appendChild(dt);
        row.appendChild(dd);
        facts.appendChild(row);
      });
      if (facts.childNodes.length) body.appendChild(facts);

      if (item.relatedPaper) {
        const related = document.createElement("p");
        related.className = "talk-related";
        const label = document.createElement("span");
        label.className = "talk-related-label";
        label.textContent = "Related paper";
        related.appendChild(label);

        const rel = item.relatedPaper;
        const cite = document.createElement("a");
        cite.href = (typeof rel === "object" && rel.anchor) || "#publications";
        if (typeof rel === "string") {
          cite.textContent = rel;
          related.appendChild(cite);
        } else {
          const bits = [];
          if (!isPending(rel.title)) bits.push(rel.title);
          if (rel.authors) bits.push(rel.authors);
          if (rel.venue) bits.push(rel.venue);
          if (rel.year) bits.push(String(rel.year));
          cite.textContent = bits.join(", ");
          related.appendChild(cite);

        }
        body.appendChild(related);
      }

      card.appendChild(body);
      if (item.category === "tech") {
        techList.appendChild(card);
      } else {
        academicList.appendChild(card);
        academicCards.push(card);
      }
    });
    if (!techList.children.length) techWrap.hidden = true;
    setupShowAll({
      items: academicCards,
      visible: 3,
      totalLabel: "Show all " + C.conferences.length + " conferences & events",
      mount: el("talk-more"),
      extra: techList.children.length ? [techWrap] : [],
    });
  }

  // —— Awards ——
  const awardRoot = el("award-list");
  if (awardRoot && Array.isArray(C.awards)) {
    awardRoot.innerHTML = "";

    function awardSortKey(date) {
      const zh = String(date || "").match(/(\d{4})\s*年\s*(\d{1,2})\s*月/);
      if (zh) return Number(zh[1]) * 100 + Number(zh[2]);
      const months = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
      const en = String(date || "").match(/(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{4})/);
      if (en) return Number(en[2]) * 100 + months[en[1]];
      return 0;
    }

    const awards = C.awards
      .map(function (item, index) {
        return {
          nameZh: item && item.nameZh ? String(item.nameZh) : "",
          date: item && item.date ? String(item.date) : "",
          index: index,
        };
      })
      .filter(function (item) {
        return item.nameZh;
      })
      .sort(function (a, b) {
        const diff = awardSortKey(b.date) - awardSortKey(a.date);
        return diff || a.index - b.index;
      });

    let group = null;
    let names = null;
    awards.forEach(function (item) {
      if (!group || group.dataset.date !== item.date) {
        group = document.createElement("li");
        group.className = "award-group";
        group.dataset.date = item.date;

        const date = document.createElement("div");
        date.className = "award-date";
        date.textContent = item.date;
        group.appendChild(date);

        names = document.createElement("ul");
        names.className = "award-names";
        group.appendChild(names);
        awardRoot.appendChild(group);
      }

      const name = document.createElement("li");
      name.textContent = item.nameZh;
      names.appendChild(name);
    });
    setupShowAll({
      items: Array.prototype.slice.call(awardRoot.children),
      visible: 3,
      totalLabel: "Show all " + awards.length + " honors & awards",
      mount: el("award-more"),
    });
  }

  // —— Certificates & English ——
  function appendCredential(root, item) {
    const issuer = item && item.issuer ? String(item.issuer) : "";
    const name = item && item.name ? String(item.name) : "";
    const detail = item && item.detail ? String(item.detail) : "";
    if (!issuer && !name) return;

    const li = document.createElement("li");
    li.className = "credential-item";

    if (issuer) {
      const org = document.createElement("span");
      org.className = "credential-issuer";
      org.textContent = issuer;
      li.appendChild(org);
      const sep = document.createElement("span");
      sep.className = "credential-sep";
      sep.textContent = "——";
      li.appendChild(sep);
    }

    const title = document.createElement("span");
    title.className = "credential-name";
    title.textContent = name;
    li.appendChild(title);

    if (detail) {
      const sep = document.createElement("span");
      sep.className = "credential-sep";
      sep.textContent = "——";
      li.appendChild(sep);
      const score = document.createElement("span");
      score.className = "credential-detail";
      score.textContent = detail;
      li.appendChild(score);
    }

    root.appendChild(li);
  }

  const certificateRoot = el("certificate-list");
  if (certificateRoot && Array.isArray(C.certificates)) {
    certificateRoot.innerHTML = "";
    C.certificates.forEach(function (item) {
      appendCredential(certificateRoot, item);
    });
  }

  const englishRoot = el("english-list");
  if (englishRoot && Array.isArray(C.english)) {
    englishRoot.innerHTML = "";
    C.english.forEach(function (item) {
      appendCredential(englishRoot, item);
    });
  }

  // —— Education ——
  const eduRoot = el("edu-list");
  if (eduRoot && Array.isArray(C.education)) {
    eduRoot.innerHTML = "";
    C.education.forEach(function (e) {
      const li = document.createElement("li");
      li.className = "edu-item";
      const period = document.createElement("div");
      period.className = "edu-period";
      period.textContent = e.period || "";
      const body = document.createElement("div");
      const degree = document.createElement("p");
      degree.className = "edu-degree";
      degree.textContent = e.degree || "";
      const school = document.createElement("p");
      school.className = "edu-school";
      school.textContent = e.school || "";
      if (e.schoolEn) school.textContent += " · " + e.schoolEn;
      body.appendChild(degree);
      body.appendChild(school);
      li.appendChild(period);
      li.appendChild(body);
      eduRoot.appendChild(li);
    });
  }

  // —— Contact ——
  const contact = C.contact || {};
  const emailLink = el("contact-email");
  if (emailLink) {
    if (contact.email && contact.email !== "your.email@example.com") {
      emailLink.href = "mailto:" + contact.email;
      emailLink.textContent = contact.email;
    } else {
      emailLink.href = "#";
      emailLink.textContent = contact.email || "your.email@example.com";
      emailLink.classList.add("is-placeholder");
    }
  }
  text(el("contact-location"), contact.location || "");

  const emailAltLink = el("contact-email-alt");
  if (emailAltLink && contact.emailAlt) {
    emailAltLink.href = "mailto:" + contact.emailAlt;
    emailAltLink.textContent = contact.emailAlt;
  }
  const phoneLink = el("contact-phone");
  const phoneItem = el("contact-phone-item");
  if (phoneLink) {
    const phone = (contact.phone || "").trim();
    if (phone) {
      const tel = phone.replace(/[^\d+]/g, "");
      phoneLink.href = "tel:" + tel;
      phoneLink.textContent = phone;
      if (phoneItem) phoneItem.hidden = false;
    } else if (phoneItem) {
      phoneItem.hidden = true;
    }
  }

  const scholar = el("link-scholar");
  const researchgate = el("link-researchgate");
  const orcid = el("link-orcid");
  const github = el("link-github");
  const linkedin = el("link-linkedin");
  const x = el("link-x");
  const youtube = el("link-youtube");
  const cvBtn = el("link-cv");
  setHref(scholar, contact.scholar, true);
  setHref(researchgate, contact.researchgate, true);
  setHref(orcid, contact.orcid, true);
  setHref(github, contact.github, true);
  setHref(linkedin, contact.linkedin, true);
  setHref(x, contact.x, true);
  setHref(youtube, contact.youtube, true);
  setHref(cvBtn, contact.cv, true);
  const heroEmail = el("hero-email");
  if (heroEmail && contact.email) heroEmail.href = "mailto:" + contact.email;
  setHref(el("hero-scholar"), contact.scholar, true);
  setHref(el("hero-cv"), contact.cv, true);

  // —— Service & outreach roles ——
  const serviceRoot = el("service-list");
  if (serviceRoot && Array.isArray(C.serviceOutreach)) {
    serviceRoot.innerHTML = "";
    C.serviceOutreach.forEach(function (role) {
      const li = document.createElement("li");
      li.textContent = role;
      serviceRoot.appendChild(li);
    });
  }

  // 联系区不再生成「待补充」提示；没有链接的按钮已由 setHref 隐藏

  (function () {
    const footerTools = el("footer-tools");
    if (!footerTools || !Array.isArray(C.tools)) return;
    footerTools.innerHTML = "";
    C.tools.forEach(function (tool, i) {
      if (i > 0) footerTools.appendChild(document.createTextNode(" · "));
      if (tool.status) {
        const span = document.createElement("span");
        span.textContent = tool.name + " (maintenance)";
        span.setAttribute("aria-disabled", "true");
        footerTools.appendChild(span);
      } else {
        const a = document.createElement("a");
        a.href = tool.url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = tool.name;
        footerTools.appendChild(a);
      }
    });
  })();
  const yearEl = el("footer-year");
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  // —— Research tools ——
  const toolRoot = el("tool-list");
  if (toolRoot && Array.isArray(C.tools)) {
    toolRoot.innerHTML = "";
    C.tools.forEach(function (tool) {
      const card = document.createElement("article");
      card.className = "tool-card";

      const head = document.createElement("div");
      head.className = "tool-card-head";

      const name = document.createElement("h2");
      name.textContent = tool.name || "";
      head.appendChild(name);

      if (tool.status) {
        const badge = document.createElement("span");
        badge.className = "tool-badge";
        badge.textContent = tool.status;
        head.appendChild(badge);
      }

      card.appendChild(head);

      const desc = document.createElement("p");
      desc.className = "tool-desc";
      desc.textContent = tool.description || "";
      card.appendChild(desc);

      if (tool.details) {
        const details = document.createElement("details");
        details.className = "tool-details";
        const summary = document.createElement("summary");
        summary.textContent = "Details";
        const body = document.createElement("p");
        body.textContent = tool.details;
        details.appendChild(summary);
        details.appendChild(body);
        card.appendChild(details);
      }

      if (tool.url) {
        const row = document.createElement("div");
        row.className = "tool-action-row";
        if (tool.status) {
          const action = document.createElement("span");
          action.className = "btn btn-disabled";
          action.setAttribute("aria-disabled", "true");
          action.textContent = "Under maintenance";
          row.appendChild(action);
          const contact = document.createElement("a");
          contact.className = "btn";
          contact.href = "mailto:" + (C.profile.email || "");
          contact.textContent = "Contact";
          row.appendChild(contact);
        } else {
          const action = document.createElement("a");
          action.className = "btn btn-primary";
          action.href = tool.url;
          action.target = "_blank";
          action.rel = "noopener noreferrer";
          action.textContent = tool.button || "Open";
          row.appendChild(action);
        }
        if (tool.accessNote) {
          const note = document.createElement("span");
          note.className = "tool-access-note";
          note.textContent = tool.accessNote;
          row.appendChild(note);
        }
        card.appendChild(row);
      }

      toolRoot.appendChild(card);
    });
  }

  revealHashTarget(true);
  window.addEventListener("hashchange", revealHashTarget);

  const toolsNote = el("tools-note");
  if (toolsNote) {
    if (C.toolsNote) {
      toolsNote.textContent = C.toolsNote;
      toolsNote.hidden = false;
    } else {
      toolsNote.hidden = true;
    }
  }
})();
