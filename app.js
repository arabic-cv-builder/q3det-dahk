/* قعدة ضحك — التشغيل */
(function () {
  "use strict";

  var ERAS = window.ERAS, ARTISTS = window.ARTISTS, JOKES = window.JOKES, WORKS = window.WORKS || {};
  var eraById = {}, artById = {};
  ERAS.forEach(function (e) { eraById[e.id] = e; });
  ARTISTS.forEach(function (a) { artById[a.id] = a; });

  var state = { era: "all", artist: "all", q: "" };
  var visible = [];        // فهارس الإفيهات الظاهرة
  var current = null;      // الإفيه المفتوح في نافذة المشاركة
  var lastBlob = null;

  var $ = function (id) { return document.getElementById(id); };
  var eraChips = $("eraChips"), artistChips = $("artistChips"), list = $("list"),
      empty = $("empty"), qInput = $("q"), lucky = $("lucky");

  /* ---------- أدوات ---------- */
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
  var DIAC = /[\u064B-\u0652\u0670\u0640]/g;
  function norm(s) {
    return String(s || "").toLowerCase()
      .replace(DIAC, "")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/ة/g, "ه")
      .replace(/ؤ/g, "و")
      .replace(/ئ/g, "ي")
      .replace(/[«»"'’“”]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }
  function artistOf(j) { return artById[j.a] || { name: "—", era: "ruwad" }; }
  function eraOf(j) { return eraById[artistOf(j).era] || ERAS[0]; }
  function srcText(j) {
    if (j.att) return "منسوبة";
    return j.s + (j.y ? " — " + j.y : "");
  }
  /* تلات حالات: لقطة متأكدة بتوقيت/مقطع، عمل كامل متأكد، ولا لسه بندوّر */
  function clipUrl(j) { return j.clip ? "https://www.youtube.com/watch?v=" + j.clip : ""; }
  function workUrl(j) { return j.v ? "https://www.youtube.com/watch?v=" + j.v : ""; }
  function searchUrl(j) {
    var line = String(j.q).split("\n")[0];
    if (line.length > 80) line = line.slice(0, 80);
    return "https://www.youtube.com/results?search_query=" + encodeURIComponent(artistOf(j).name + " " + line);
  }
  function ytLink(j) { return clipUrl(j) || workUrl(j) || searchUrl(j); }
  function ytActs(j) {
    var c = clipUrl(j), w = workUrl(j);
    var t = ' target="_blank" rel="noopener noreferrer">';
    if (c) return '<a class="btn yt clip" href="' + esc(c) + '"' + t + 'شوف اللقطة</a>' +
                  (w ? '<a class="btn yt2" href="' + esc(w) + '"' + t + 'العمل كامل</a>' : '');
    if (w) return '<a class="btn yt work" href="' + esc(w) + '"' + t + 'شوف العمل كامل</a>';
    return '<a class="btn yt search" href="' + esc(searchUrl(j)) + '"' + t + 'دوّر على اللقطة</a>';
  }
  function stats() {
    var c = 0, w = 0, r = 0;
    JOKES.forEach(function (j) {
      if (j.clip) c++; else if (j.v) w++; else r++;
    });
    return { clips: c, works: w, search: r };
  }
  function shareUrl(i) { return location.href.split("#")[0] + "#j" + i; }
  function waLink(j, i) {
    var txt = "«" + j.q + "»\n— " + artistOf(j).name + "\n" + shareUrl(i);
    return "https://wa.me/?text=" + encodeURIComponent(txt);
  }

  /* ---------- تصويت ---------- */
  function hash36(str) {
    var h = 5381;
    for (var i = 0; i < str.length; i++) { h = ((h * 33) ^ str.charCodeAt(i)) >>> 0; }
    return h.toString(36);
  }
  function voteKey(j) { return "v_" + j.a + "_" + hash36(norm(j.q)); }
  var voteCache = {}, voteQueue = [], voteBusy = 0;
  function fetchVote(i, cb) {
    var k = voteKey(JOKES[i]);
    if (voteCache[k] != null) { cb(voteCache[k]); return; }
    voteQueue.push({ k: k, cb: cb });
    drainVotes();
  }
  function drainVotes() {
    while (voteBusy < 4 && voteQueue.length) {
      (function (it) {
        voteBusy++;
        fetch(CNT + "get/" + NS + "/" + it.k, { cache: "no-store" })
          .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
          .then(function (x) {
            var v = (x.d && typeof x.d.value === "number") ? x.d.value : 0;
            voteCache[it.k] = v;
            if (it.cb) it.cb(v);
          })
          .catch(function () {})
          .then(function () { voteBusy--; drainVotes(); });
      })(voteQueue.shift());
    }
  }
  function doVote(i, btn) {
    var j = JOKES[i], k = voteKey(j), vn = btn.querySelector(".vn");
    var voted = false;
    try { voted = localStorage.getItem("qd_" + k) === "1"; } catch (e) {}
    if (voted) { toast("انت صوّتت للإفيه ده قبل كدة"); return; }
    btn.classList.add("on");
    fetch(CNT + "hit/" + NS + "/" + k, { cache: "no-store" })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        var v = (d && typeof d.value === "number") ? d.value : null;
        if (v != null) { voteCache[k] = v; if (vn) vn.textContent = v; }
        try { localStorage.setItem("qd_" + k, "1"); } catch (e) {}
        toast("تم التصويت");
      })
      .catch(function () { btn.classList.remove("on"); toast("التصويت مش شغال دلوقتي"); });
  }

  function countBy(fn) {
    var m = {};
    JOKES.forEach(function (j) { var k = fn(j); if (k) m[k] = (m[k] || 0) + 1; });
    return m;
  }
  var perArtist = countBy(function (j) { return j.a; });
  var perEra = countBy(function (j) { return artistOf(j).era; });

  /* ---------- العدادات ----------
     Abacus (abacus.jasoncameron.dev): خدمة عد مجانية على Cloudflare، من غير سيرفر
     ولا مفتاح ولا تسجيل. لو الخدمة وقعت، العداد بيختفي بهدوء والموقع بيفضل شغال. */
  var CNT = "https://abacus.jasoncameron.dev/", NS = "q3det-dahk";
  function bump(kind, key, el) {
    fetch(CNT + kind + "/" + NS + "/" + key, { cache: "no-store" })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (x) {
        if (!el) return;
        var v = (x.d && typeof x.d.value === "number") ? x.d.value : (x.ok ? null : 0);
        if (v === null) return;
        $(el).textContent = v;
        $("counters").hidden = false;
      renderStats();
      })
      .catch(function () { /* الخدمة مش رادة */ });
  }

  var toastTimer;
  function toast(msg) {
    var t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("show"); }, 1900);
  }

  /* ---------- شرائح العصور ---------- */
  function renderEras() {
    var html = '<button class="era" role="tab" data-era="all" aria-selected="' + (state.era === "all") +
      '" style="--c:#1C1917"><span>كل العصور</span><small>' + JOKES.length + ' إفيه</small></button>';
    ERAS.forEach(function (e) {
      html += '<button class="era" role="tab" data-era="' + e.id + '" aria-selected="' + (state.era === e.id) +
        '" style="--c:' + e.color + '"><span>' + esc(e.name) + '</span><small>' + esc(e.years) +
        ' · ' + (perEra[e.id] || 0) + '</small></button>';
    });
    eraChips.innerHTML = html;
  }

  /* ---------- شرائح الفنانين ---------- */
  function renderArtists() {
    var html = "";
    var n = state.era === "all" ? ARTISTS.length
      : ARTISTS.filter(function (a) { return a.era === state.era; }).length;
    html += '<button class="chip" data-artist="all" aria-pressed="' + (state.artist === "all") +
      '">كل الفنانين<span>' + n + '</span></button>';
    ARTISTS.forEach(function (a) {
      if (state.era !== "all" && a.era !== state.era) return;
      html += '<button class="chip" data-artist="' + a.id + '" aria-pressed="' + (state.artist === a.id) +
        '">' + esc(a.name) + '<span>' + (perArtist[a.id] || 0) + '</span></button>';
    });
    artistChips.innerHTML = html;
  }

  /* ---------- القائمة ---------- */
  var vio = (typeof IntersectionObserver !== "undefined") ? new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (!en.isIntersecting) return;
      vio.unobserve(en.target);
      var b = en.target, i = +b.getAttribute("data-vote");
      fetchVote(i, function (v) { var vn = b.querySelector(".vn"); if (vn) vn.textContent = v; });
    });
  }, { rootMargin: "250px" }) : null;

  function matches(j) {
    if (state.artist !== "all" && j.a !== state.artist) return false;
    var e = artistOf(j).era;
    if (state.era !== "all" && e !== state.era) return false;
    if (!state.q) return true;
    var hay = norm([j.q, j.c, j.s, artistOf(j).name, eraById[e] ? eraById[e].name : ""].join(" "));
    return norm(state.q).split(" ").every(function (w) { return hay.indexOf(w) !== -1; });
  }

  function cardHTML(j, i) {
    var a = artistOf(j), e = eraById[a.era] || ERAS[0];
    var meta = j.att
      ? '<span class="tag att">منسوبة</span><span>مش لاقيين العمل اللي اتقالت فيه</span>'
      : (WORKS[j.s]
          ? '<button class="tag wtag" type="button" data-work="' + esc(j.s) + '" title="تفاصيل العمل">' + esc(j.s) + '<span class="info">i</span></button>'
          : '<span class="tag">' + esc(j.s) + '</span>') +
        (j.y ? '<span class="yr">' + j.y + '</span>' : '');
    return '<article class="card" id="j' + i + '" style="--c:' + e.color + '">' +
      '<button class="who" type="button" data-artinfo="' + a.id + '" title="نبذة عن ' + esc(a.name) + '">' +
        '<span class="dot"></span>' + esc(a.name) + '<span class="info">i</span></button>' +
      (j.c ? '<p class="ctx">' + esc(j.c) + '</p>' : '') +
      '<p class="quote">' + esc(j.q).replace(/\n/g, "<br>") + '</p>' +
      '<div class="meta">' + meta +
        '<button class="vote" type="button" data-vote="' + i + '" aria-label="صوّت للإفيه">' +
          '<span class="hh">♥</span><span class="vn">—</span></button>' +
      '</div>' +
      '<div class="acts">' +
        '<button class="btn pri grow" data-share="' + i + '">شارك الإفيه</button>' +
        '<a class="btn wa" href="' + esc(waLink(j, i)) + '" target="_blank" rel="noopener noreferrer">واتساب</a>' +
        ytActs(j) +
      '</div></article>';
  }

  function renderStats() {
    var st = stats(), el = $("stats");
    if (!el) return;
    el.innerHTML = "الإفيهات: <b>" + JOKES.length + "</b> · لقطات متأكدة: <b>" + st.clips +
      "</b> · أعمال كاملة متأكدة: <b>" + st.works + "</b> · لسه بندوّر: <b>" + st.search + "</b>";
  }

  function render() {
    renderEras();
    renderArtists();
    visible = [];
    var html = "";
    ERAS.forEach(function (e) {
      if (state.era !== "all" && state.era !== e.id) return;
      var items = [];
      JOKES.forEach(function (j, i) { if (matches(j) && artistOf(j).era === e.id) items.push(i); });
      if (!items.length) return;
      visible = visible.concat(items);
      html += '<section><div class="erahead" style="--c:' + e.color + '">' +
        '<h2>' + esc(e.name) + '</h2><span class="yrs">' + esc(e.years) + '</span>' +
        '<span class="n">' + items.length + ' إفيه</span></div>' +
        '<div class="grid">' + items.map(function (i) { return cardHTML(JOKES[i], i); }).join("") +
        '</div></section>';
    });
    list.innerHTML = html;
    empty.hidden = visible.length > 0;
    var vbs = list.querySelectorAll(".vote");
    if (vio) { Array.prototype.forEach.call(vbs, function (b) { vio.observe(b); }); }
    else {
      Array.prototype.forEach.call(vbs, function (b) {
        var i = +b.getAttribute("data-vote");
        fetchVote(i, function (v) { var vn = b.querySelector(".vn"); if (vn) vn.textContent = v; });
      });
    }
  }

  /* ---------- كارت المشاركة (canvas) ---------- */
  var FONT = '"Noto Kufi Arabic","Segoe UI",Tahoma,Arial,sans-serif';

  function wrapLines(ctx, text, maxW) {
    var out = [];
    String(text).split("\n").forEach(function (par) {
      var words = par.split(" "), line = "";
      words.forEach(function (w) {
        var t = line ? line + " " + w : w;
        if (ctx.measureText(t).width > maxW && line) { out.push(line); line = w; }
        else { line = t; }
      });
      out.push(line);
    });
    return out;
  }

  function siteLabel() {
    if (location.protocol === "file:") return "قعدة ضحك";
    var host = location.hostname.replace(/^www\./, "");
    var path = location.pathname.replace(/index\.html$/, "").replace(/\/$/, "");
    return host + path;
  }

  function drawCard(j) {
    var cv = $("cardCanvas"), W = 1080, H = 1350;
    cv.width = W; cv.height = H;
    var x = cv.getContext("2d");
    var a = artistOf(j), e = eraById[a.era] || ERAS[0];
    var col = e.color;

    x.fillStyle = "#FDF8F0"; x.fillRect(0, 0, W, H);
    x.fillStyle = col; x.fillRect(0, 0, W, 14);
    x.strokeStyle = "#EADFCB"; x.lineWidth = 3;
    x.strokeRect(44, 44, W - 88, H - 88);

    x.direction = "rtl"; x.textAlign = "center"; x.textBaseline = "middle";

    // اسم الفنان
    x.fillStyle = col;
    x.font = "700 44px " + FONT;
    x.fillText(a.name, W / 2, 150);

    // النص: أكبر حجم يكمّل في المساحة
    var maxW = W - 190, sizes = [70, 62, 56, 50, 44, 40], lines = [], fs = 40, lh = 0;
    for (var s = 0; s < sizes.length; s++) {
      fs = sizes[s]; lh = Math.round(fs * 1.55);
      x.font = "700 " + fs + "px " + FONT;
      lines = wrapLines(x, j.q, maxW);
      if (lines.length * lh <= 660) break;
    }
    x.fillStyle = "#1C1917";
    var blockH = lines.length * lh;
    var startY = 700 - blockH / 2 + lh / 2;
    lines.forEach(function (ln, i) { x.fillText(ln, W / 2, startY + i * lh); });

    // المصدر
    x.font = "500 32px " + FONT;
    x.fillStyle = "#7A7068";
    var srcLines = wrapLines(x, j.att ? "منسوبة — مصدرها مش مؤكد" : srcText(j), W - 260);
    srcLines.slice(0, 2).forEach(function (ln, i) {
      x.fillText(ln, W / 2, H - 300 + i * 44);
    });

    // اسم الموقع
    x.strokeStyle = "#EADFCB"; x.lineWidth = 2;
    x.beginPath(); x.moveTo(W / 2 - 90, H - 215); x.lineTo(W / 2 + 90, H - 215); x.stroke();

    x.fillStyle = "#1C1917"; x.font = "800 48px " + FONT;
    x.fillText("قعدة ضحك", W / 2, H - 150);
    x.fillStyle = "#7A7068"; x.font = "500 30px " + FONT;
    x.fillText(siteLabel(), W / 2, H - 95);
    return cv;
  }

  function jokeText(j) {
    var a = artistOf(j);
    return "«" + j.q + "»\n— " + a.name + (j.att ? " (منسوبة)" : " — " + srcText(j)) +
      "\n\nقعدة ضحك — " + siteLabel();
  }

  function openShare(i) {
    current = i;
    var j = JOKES[i];
    drawCard(j);
    $("modalTitle").textContent = artistOf(j).name;
    $("modalYt").href = ytLink(j);
    $("modalYt").textContent = clipUrl(j) ? "شوف اللقطة على يوتيوب ↗"
      : workUrl(j) ? "شوف العمل كامل على يوتيوب ↗" : "دوّر على اللقطة على يوتيوب ↗";
    $("modal").hidden = false;
    document.body.style.overflow = "hidden";
    $("btnShareNative").hidden = !(navigator.canShare);
  }
  function closeShare() {
    $("modal").hidden = true;
    document.body.style.overflow = "";
    current = null;
  }

  function copyText(txt, okMsg) {
    var done = function () { toast(okMsg || "اتنسخ"); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(done, fallback);
    } else { fallback(); }
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = txt; ta.setAttribute("readonly", "");
      ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); done(); } catch (e) { toast("مش قادر أنسخ، جرّب تحدّد النص"); }
      document.body.removeChild(ta);
    }
  }

  function download() {
    bump("hit", "shares", "cShares");
    var cv = $("cardCanvas");
    var name = "q3det-dahk-" + (current != null ? current + 1 : "card") + ".png";
    cv.toBlob(function (blob) {
      lastBlob = blob;
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      toast("الصورة اتحمّلت");
    }, "image/png");
  }

  function shareNative() {
    bump("hit", "shares", "cShares");
    var cv = $("cardCanvas");
    cv.toBlob(function (blob) {
      var file = new File([blob], "q3det-dahk.png", { type: "image/png" });
      var data = { files: [file], title: "قعدة ضحك", text: jokeText(JOKES[current]) };
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share(data).catch(function () { /* المستخدم قفل */ });
      } else {
        download();
      }
    }, "image/png");
  }

  /* ---------- كارت الفنان ---------- */
  function wikiUrl(a) {
    return "https://ar.wikipedia.org/wiki/" + encodeURIComponent(String(a.wiki).replace(/ /g, "_"));
  }
  function openArtist(id) {
    var a = artById[id];
    if (!a) return;
    var e = eraById[a.era] || ERAS[0];
    $("artName").textContent = a.name;
    $("artMeta").textContent = (a.born ? "اتولد سنة " + a.born + " · " : "") +
      e.name + " (" + e.years + ") · " + (perArtist[a.id] || 0) + " إفيه";
    $("artBio").textContent = a.bio || "";
    var w = $("artWiki");
    if (a.wiki) { w.href = wikiUrl(a); w.hidden = false; }
    else { w.hidden = true; w.removeAttribute("href"); }
    $("artFilter").setAttribute("data-go", a.id);
    $("artPage").href = "artist/" + a.id + ".html";
    $("artistModal").hidden = false;
    document.body.style.overflow = "hidden";
  }
  function closeArtist() {
    $("artistModal").hidden = true;
    document.body.style.overflow = "";
  }

  /* ---------- كارت العمل ---------- */
  function workTitle(s) {
    var m = /«([^»]+)»/.exec(String(s || ""));
    return m ? m[1] : String(s || "");
  }
  function openWork(s) {
    var w = WORKS[s] || {}, list = [];
    JOKES.forEach(function (j) { if (j.s === s) list.push(j); });
    var withV = null;
    list.forEach(function (j) { if (!withV && j.v) withV = j; });
    $("wkName").textContent = workTitle(s);
    var bits = [];
    if (w.type) bits.push(w.type);
    if (w.year) bits.push("سنة " + w.year);
    bits.push(list.length + " إفيه في الموقع");
    $("wkMeta").textContent = bits.join(" · ");
    if (w.dir) { $("wkDir").hidden = false; $("wkDir").textContent = "المخرج: " + w.dir; } else { $("wkDir").hidden = true; }
    if (w.cast && w.cast.length) {
      $("wkCast").hidden = false;
      $("wkCast").textContent = "أشهر ممثلينه: " + w.cast.join(" · ");
    } else { $("wkCast").hidden = true; }
    var wl = $("wkWiki");
    if (w.wiki) {
      wl.href = "https://ar.wikipedia.org/wiki/" + encodeURIComponent(String(w.wiki).replace(/ /g, "_"));
      wl.hidden = false;
    } else { wl.hidden = true; wl.removeAttribute("href"); }
    var wa = $("wkWatch");
    if (withV) { wa.href = "https://www.youtube.com/watch?v=" + withV.v; wa.textContent = "شوف العمل على يوتيوب ↗"; }
    else {
      wa.href = "https://www.youtube.com/results?search_query=" + encodeURIComponent(workTitle(s));
      wa.textContent = "دوّر على العمل على يوتيوب ↗";
    }
    $("workModal").hidden = false;
    document.body.style.overflow = "hidden";
  }
  function closeWork() {
    $("workModal").hidden = true;
    document.body.style.overflow = "";
  }

  /* ---------- أحداث ---------- */
  eraChips.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-era]"); if (!b) return;
    state.era = b.getAttribute("data-era");
    if (state.artist !== "all" && artById[state.artist].era !== state.era && state.era !== "all") state.artist = "all";
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  artistChips.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-artist]"); if (!b) return;
    state.artist = b.getAttribute("data-artist");
    render();
  });

  var qTimer;
  qInput.addEventListener("input", function () {
    clearTimeout(qTimer);
    qTimer = setTimeout(function () {
      state.q = qInput.value.trim();
      if (state.q) { state.era = "all"; state.artist = "all"; }
      render();
    }, 120);
  });

  list.addEventListener("click", function (ev) {
    if (ev.target.closest("a.yt")) { bump("hit", "clicks", "cClicks"); }
    if (ev.target.closest("a.wa")) { bump("hit", "shares", "cShares"); }
    var vb = ev.target.closest("[data-vote]");
    if (vb) { doVote(+vb.getAttribute("data-vote"), vb); return; }
    var wk = ev.target.closest("[data-work]");
    if (wk) { openWork(wk.getAttribute("data-work")); return; }
    var w = ev.target.closest("[data-artinfo]"),
        s = ev.target.closest("[data-share]"), c = ev.target.closest("[data-copy]");
    if (w) { openArtist(w.getAttribute("data-artinfo")); }
    else if (s) { openShare(+s.getAttribute("data-share")); }
    else if (c) { copyText(jokeText(JOKES[+c.getAttribute("data-copy")]), "الإفيه اتنسخ"); }
  });

  lucky.addEventListener("click", function () {
    if (!visible.length) { toast("مفيش إفيهات في الفلتر ده"); return; }
    var i = visible[Math.floor(Math.random() * visible.length)];
    state.era = "all"; state.artist = "all"; state.q = ""; qInput.value = "";
    render();
    var card = $("j" + i);
    if (card) {
      card.scrollIntoView({ behavior: "smooth", block: "center" });
      card.classList.add("hl");
      setTimeout(function () { card.classList.remove("hl"); }, 2600);
    }
  });

  $("modal").addEventListener("click", function (ev) {
    if (ev.target === $("modal") || ev.target.closest("[data-close]")) closeShare();
  });
  $("workModal").addEventListener("click", function (ev) {
    if (ev.target === $("workModal") || ev.target.closest("[data-wkclose]")) closeWork();
  });
  $("artistModal").addEventListener("click", function (ev) {
    if (ev.target === $("artistModal") || ev.target.closest("[data-artclose]")) { closeArtist(); return; }
    var g = ev.target.closest("[data-go]");
    if (g) {
      var ar = artById[g.getAttribute("data-go")];
      if (!ar) return;
      state.era = ar.era; state.artist = ar.id; state.q = ""; qInput.value = "";
      closeArtist(); render();
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  });
  $("btnDownload").addEventListener("click", download);
  $("btnShareNative").addEventListener("click", shareNative);
  $("modalYt").addEventListener("click", function () { bump("hit", "clicks", "cClicks"); });
  $("btnCopyText").addEventListener("click", function () {
    if (current != null) { bump("hit", "shares", "cShares"); copyText(jokeText(JOKES[current]), "نص الإفيه اتنسخ"); }
  });
  $("btnCopyLink").addEventListener("click", function () {
    if (current != null) {
      var u = location.href.split("#")[0] + "#j" + current;
      copyText(u, "لينك الإفيه اتنسخ");
    }
  });

  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape" && !$("modal").hidden) closeShare();
    if (ev.key === "Escape" && !$("artistModal").hidden) closeArtist();
    if (ev.key === "Escape" && !$("workModal").hidden) closeWork();
    if (ev.key === "/" && document.activeElement !== qInput) { ev.preventDefault(); qInput.focus(); }
  });

  function jumpToHash() {
    var m = /^#j(\d+)$/.exec(location.hash);
    if (!m) return;
    var i = +m[1];
    if (!JOKES[i]) return;
    state.era = "all"; state.artist = "all"; state.q = ""; qInput.value = "";
    render();
    var card = $("j" + i);
    if (card) {
      card.scrollIntoView({ behavior: "smooth", block: "center" });
      card.classList.add("hl");
      setTimeout(function () { card.classList.remove("hl"); }, 3000);
    }
  }
  window.addEventListener("hashchange", jumpToHash);

  function syncHeights() {
    var h = document.querySelector(".top").offsetHeight;
    document.documentElement.style.setProperty("--hdr", h + "px");
  }
  window.addEventListener("resize", syncHeights);

  /* ---------- تشغيل ---------- */
  var seen = false;
  try { seen = !!sessionStorage.getItem("qd_v"); if (!seen) sessionStorage.setItem("qd_v", "1"); } catch (e) {}
  bump(seen ? "get" : "hit", "visits", "cVisits");
  renderStats();
  bump("get", "shares", "cShares");
  bump("get", "clicks", "cClicks");

  $("stat").textContent = JOKES.length + " إفيه · " + ARTISTS.length + " فنان · " + ERAS.length + " عصور";
  render();
  syncHeights();
  jumpToHash();
})();
