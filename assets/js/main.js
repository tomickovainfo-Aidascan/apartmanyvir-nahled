/* =========================================================
   Apartmány Vir · chování webu
   ========================================================= */
(function () {
  "use strict";
  var V = window.VIR || {};
  var T = V.texty || {}; // jazykový slovník textů z main.js (nastaveni.js); chybí-li, používá se čeština
  var malePohyby = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var $ = function (s, k) { return (k || document).querySelector(s); };
  var $$ = function (s, k) { return Array.prototype.slice.call((k || document).querySelectorAll(s)); };
  var clamp = function (x, a, b) { return Math.max(a, Math.min(b, x)); };
  var ease = function (t) { return t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; };
  var usek = function (p, a, b) { return clamp((p - a) / (b - a), 0, 1); };

  /* ---------- Měření v Google Analytics (jen po souhlasu, bez osobních údajů) ---------- */
  function udalost(nazev, parametry) {
    try { if (window.__gaNacteno && typeof window.gtag === "function") window.gtag("event", nazev, parametry || {}); } catch (e) {}
  }
  // kliknutí na telefon, WhatsApp a e-mail kdekoli na webu
  document.addEventListener("click", function (ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest("a[href]") : null;
    if (!a) return;
    var h = a.getAttribute("href") || "", sekce = a.closest("section[id], footer, header");
    var kde = sekce ? (sekce.id || sekce.tagName.toLowerCase()) : "jinde";
    if (h.indexOf("tel:") === 0) udalost("click_phone", { umisteni: kde });
    else if (h.indexOf("wa.me") > -1 && h.indexOf("385997647554") === -1) udalost("click_whatsapp", { umisteni: kde });
    else if (h.indexOf("mailto:") === 0) udalost("click_email", { umisteni: kde });
  });

  /* ---------- Data a pomocné funkce pro termíny ---------- */
  function d(s) { var x = s.split("-"); return new Date(+x[0], +x[1] - 1, +x[2]); }
  function iso(dt) { return dt.getFullYear() + "-" + ("0" + (dt.getMonth() + 1)).slice(-2) + "-" + ("0" + dt.getDate()).slice(-2); }
  function plusDny(dt, n) { var x = new Date(dt); x.setDate(x.getDate() + n); return x; }
  function kratce(dt) { return T.mesice_zkr ? dt.getDate() + " " + T.mesice_zkr[dt.getMonth()] : dt.getDate() + ". " + (dt.getMonth() + 1) + "."; }
  function dlouze(dt) { return T.mesice_zkr ? dt.getDate() + " " + T.mesice_zkr[dt.getMonth()] + " " + dt.getFullYear() : dt.getDate() + ". " + (dt.getMonth() + 1) + ". " + dt.getFullYear(); }
  function kc(n) {
    var m = V.mena || { locale: "cs-CZ", kod: "Kč" };
    var t = n.toLocaleString(m.locale).replace(/\s/g, " ");
    if (m.tisice) t = t.replace(/[,.]/g, m.tisice);
    return t + " " + m.kod;
  }
  function soboty(od, doo) {
    var x = d(od), konec = d(doo), out = [];
    while (x.getDay() !== 6) x = plusDny(x, 1);
    while (x <= konec) { out.push(new Date(x)); x = plusDny(x, 7); }
    return out;
  }
  // rozsah kalendáře: od 1. dne aktuálního měsíce do konce příštího roku (nebo podle nastavení)
  var ROZSAH = (function () {
    var t = new Date();
    var od = t.getFullYear() + "-" + ("0" + (t.getMonth() + 1)).slice(-2) + "-01";
    var doo = (V.rozsah && V.rozsah.do) || (t.getFullYear() + 1) + "-12-31";
    return { od: od, do: doo };
  })();
  function cenaTydne(apt, sobota) {
    var m = sobota.getMonth() + 1, c = (V.ceny || {})[apt];
    if (!c) return null;
    if (m === 7 || m === 8) return c.cervenecSrpen;
    if (m === 6 || m === 9) return c.cervenZari;
    return null; // květen, říjen: na dotaz
  }

  var rezervace = null, rezervaceChyba = false, jeUkazka = false, nacitani = null;
  // zkušební přepínač pro kontrolu pojistek: ?test=zaloha | ?test=chyba | ?test=poptavka
  var TEST = (new URLSearchParams(window.location.search)).get("test") || "";
  // fetch s časovým limitem, ať host nečeká donekonečna
  function casLimit(url, moznosti, ms) {
    var ac = window.AbortController ? new AbortController() : null, stopka;
    moznosti = moznosti || {};
    if (ac) { moznosti.signal = ac.signal; stopka = setTimeout(function () { ac.abort(); }, ms || 10000); }
    return fetch(url, moznosti).then(function (r) { clearTimeout(stopka); return r; }, function (e) { clearTimeout(stopka); throw e; });
  }
  // den podle chorvatského času ("2027-01-16T14:00:00+01:00" -> "2027-01-16")
  function denVPasmu(s) {
    try { return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Zagreb", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(s)); }
    catch (e) { return String(s).slice(0, 10); }
  }
  // obsazenost přímo z veřejných Google Kalendářů (jen začátky a konce, bez názvů)
  function zGooglu() {
    var g = V.googleKalendar;
    if (!g || !g.klic || !g.kalendare) return Promise.reject(new Error("bez Google kalendáře"));
    var od = plusDny(new Date(), -31).toISOString(), doo = plusDny(new Date(), 550).toISOString();
    var apts = Object.keys(g.kalendare);
    function stranky(id, token) {
      var url = "https://www.googleapis.com/calendar/v3/calendars/" + encodeURIComponent(id) + "/events?key=" + encodeURIComponent(g.klic)
        + "&singleEvents=true&maxResults=2500&timeMin=" + encodeURIComponent(od) + "&timeMax=" + encodeURIComponent(doo)
        + (token ? "&pageToken=" + encodeURIComponent(token) : "");
      return casLimit(url, {}, 10000).then(function (r) { if (!r.ok) throw new Error("Google " + r.status); return r.json(); })
        .then(function (j) {
          var polozky = j.items || [];
          return j.nextPageToken ? stranky(id, j.nextPageToken).then(function (dalsi) { return polozky.concat(dalsi); }) : polozky;
        });
    }
    return Promise.all(apts.map(function (apt) { return stranky(g.kalendare[apt], ""); })).then(function (vysledky) {
      var out = {};
      apts.forEach(function (apt, i) {
        out[apt] = vysledky[i]
          .filter(function (u) { return u.status !== "cancelled" && u.transparency !== "transparent" && u.start && u.end; })
          .map(function (u) {
            // celodenní událost: Google ukládá konec jako den PO posledním dni, Soňa zadává „do dne odjezdu“
            if (u.start.date) return [u.start.date, iso(plusDny(d(u.end.date), -1))];
            return [denVPasmu(u.start.dateTime), denVPasmu(u.end.dateTime)];
          })
          .filter(function (r) { return r[1] > r[0]; });
      });
      return out;
    });
  }
  // záloha: stávající Apps Script
  function zeSkriptu() {
    if (!V.kalendarUrl) return Promise.reject(new Error("bez zálohy"));
    return casLimit(V.kalendarUrl, {}, 15000).then(function (r) { if (!r.ok) throw new Error("skript " + r.status); return r.json(); })
      .then(function (j) { if (!j || typeof j !== "object" || Array.isArray(j)) throw new Error("skript: divná odpověď"); return j; });
  }
  function nactiRezervace() {
    if (nacitani) return nacitani;
    if (!(V.googleKalendar && V.googleKalendar.klic) && !V.kalendarUrl) {
      jeUkazka = true;
      rezervace = V.ukazkoveRezervace || {};
      document.documentElement.classList.add("je-ukazka");
      nacitani = Promise.resolve(rezervace);
      return nacitani;
    }
    var prvni = (TEST === "zaloha" || TEST === "chyba") ? Promise.reject(new Error("test: bez Googlu")) : zGooglu();
    nacitani = prvni
      .catch(function (e) { if (window.console) console.warn("Obsazenost z Googlu se nenačetla, zkouším zálohu.", e); return TEST === "chyba" ? Promise.reject(new Error("test: bez zálohy")) : zeSkriptu(); })
      .then(function (j) { rezervace = j; return j; })
      .catch(function (e) {
        if (window.console) console.warn("Obsazenost se nepodařilo načíst.", e);
        rezervace = null; rezervaceChyba = true;
        document.documentElement.classList.add("obsazenost-chyba");
        return null;
      });
    return nacitani;
  }
  function obsazenaNoc(apt, den) { // noc ze dne "den" na další den
    var r = (rezervace && rezervace[apt]) || [];
    for (var i = 0; i < r.length; i++) {
      if (den >= d(r[i][0]) && den < d(r[i][1])) return true;
    }
    return false;
  }
  function tydenObsazeny(apt, sobota) {
    for (var i = 0; i < 7; i++) if (obsazenaNoc(apt, plusDny(sobota, i))) return true;
    return false;
  }

  /* ---------- Hlavička a menu ---------- */
  var hlavicka = $(".hlavicka");
  var hero = $(".hero");
  var aptHero = $(".apt-hero");
  var burger = $(".burger"), menu = $(".menu");
  function stavHlavicky() {
    if (!hlavicka || hlavicka.classList.contains("je-svetla")) return;
    var hranice = 60;
    if (hero) hranice = hero.offsetTop + hero.offsetHeight - 80;
    else if (aptHero) hranice = aptHero.offsetHeight - 80;
    var za = window.scrollY > hranice;
    hlavicka.classList.toggle("je-plna", za || (menu && menu.classList.contains("je-otevrene")));
    document.body.classList.toggle("po-hero", za);
  }
  if (burger && menu) {
    burger.addEventListener("click", function () {
      var o = menu.classList.toggle("je-otevrene");
      burger.setAttribute("aria-expanded", o ? "true" : "false");
      if (o) hlavicka.classList.add("je-plna"); else stavHlavicky();
    });
    $$("a", menu).forEach(function (a) { a.addEventListener("click", function () { menu.classList.remove("je-otevrene"); burger.setAttribute("aria-expanded", "false"); }); });
  }

  /* ---------- Paralaxa ---------- */
  var paralaxy = malePohyby ? [] : $$("[data-parallax]");
  function vykresliParalaxy() {
    var vh = window.innerHeight;
    paralaxy.forEach(function (el) {
      var kont = el.parentElement;
      if (kont && kont.tagName === "PICTURE") kont = kont.parentElement;
      var r = kont.getBoundingClientRect();
      if (r.bottom < -100 || r.top > vh + 100) return;
      var k = parseFloat(el.getAttribute("data-parallax")) || 0.12;
      var stred = r.top + r.height / 2 - vh / 2;
      el.style.transform = "translate3d(0," + (-stred * k).toFixed(1) + "px,0)" + (el.tagName === "IMG" ? " scale(1.12)" : "");
    });
  }

  /* ---------- Prezentace: cesta od domu k moři (karusel, nic se nepřipíná) ---------- */
  var prez = $("[data-prezentace]");
  var prezSnimky = prez ? $$("img", prez) : [];
  var prezPopis = prez ? $(".prezentace figcaption", prez) : null;
  var prezTecky = prez ? $$(".prezentace__tecky button", prez) : [];
  var prezPas = prez ? $(".prezentace__pas", prez) : null;
  var prezSipkaPrev = prez ? $(".prezentace__sipka--prev", prez) : null;
  var prezSipkaNext = prez ? $(".prezentace__sipka--next", prez) : null;
  var mobilPrez = function () { return window.innerWidth <= 900; };

  if (prez && prezSnimky.length) {
    var prezN = prezSnimky.length, prezAkt = 0, prezCasovac = null, prezObnovit = null, prezVidet = true;

    var oznacPrezentaci = function (i) {
      prezAkt = ((i % prezN) + prezN) % prezN;
      prezSnimky.forEach(function (img, j) { img.classList.toggle("aktivni", j === prezAkt); });
      if (prezPopis) prezPopis.textContent = prezSnimky[prezAkt].getAttribute("data-popisek");
      prezTecky.forEach(function (t, j) { t.classList.toggle("aktivni", j === prezAkt); });
    };
    function prezJdiNa(i) {
      if (mobilPrez() && prezPas) prezPas.scrollTo({ left: i * prezPas.clientWidth, behavior: "smooth" });
      else oznacPrezentaci(i);
    }
    function prezSpustit() {
      clearInterval(prezCasovac);
      if (malePohyby || !prezVidet) return;
      prezCasovac = setInterval(function () { prezJdiNa(prezAkt + 1); }, 1500);
    }
    function prezZastavit() { clearInterval(prezCasovac); prezCasovac = null; }
    function prezPoInterakci() {
      prezZastavit();
      clearTimeout(prezObnovit);
      prezObnovit = setTimeout(prezSpustit, 8000);
    }

    oznacPrezentaci(0);
    prezSpustit();

    if (prezSipkaPrev) prezSipkaPrev.addEventListener("click", function () { prezJdiNa(prezAkt - 1); prezPoInterakci(); });
    if (prezSipkaNext) prezSipkaNext.addEventListener("click", function () { prezJdiNa(prezAkt + 1); prezPoInterakci(); });
    prezTecky.forEach(function (t, i) { t.addEventListener("click", function () { prezJdiNa(i); prezPoInterakci(); }); });
    prez.addEventListener("mouseenter", prezPoInterakci);
    prez.addEventListener("pointerdown", prezPoInterakci);
    if (prezPas) {
      // mobil a tablet: listování prstem
      prezPas.addEventListener("scroll", function () {
        if (!mobilPrez()) return;
        oznacPrezentaci(Math.round(prezPas.scrollLeft / prezPas.clientWidth));
      }, { passive: true });
      prezPas.addEventListener("touchstart", prezPoInterakci, { passive: true });
    }
    if ("IntersectionObserver" in window) {
      var ioPrez = new IntersectionObserver(function (zaznamy) {
        prezVidet = zaznamy[0].isIntersecting;
        if (prezVidet) prezSpustit(); else prezZastavit();
      }, { threshold: 0.3 });
      ioPrez.observe(prez);
    }
  }

  /* ---------- Ostrov Vir: tečky u posouvání prstem na mobilu ---------- */
  var ostrovKarty = $("[data-ostrov-karty]");
  var ostrovTecky = ostrovKarty ? $$("button", $("[data-ostrov-tecky]") || document) : [];
  if (ostrovKarty && ostrovTecky.length) {
    ostrovKarty.addEventListener("scroll", function () {
      if (window.innerWidth > 640) return;
      var karty = $$(".ostrov-karta", ostrovKarty);
      if (!karty.length) return;
      var sirka = karty[0].getBoundingClientRect().width + 16; // + gap
      var i = clamp(Math.round(ostrovKarty.scrollLeft / sirka), 0, karty.length - 1);
      ostrovTecky.forEach(function (t, j) { t.classList.toggle("aktivni", j === i); });
    }, { passive: true });
  }

  /* ---------- Hlavní smyčka ---------- */
  var bezi = false;
  function snimek() {
    bezi = false;
    vykresliParalaxy();
  }
  function pozadej() { if (!bezi) { bezi = true; requestAnimationFrame(snimek); } }
  function priScrollu() { stavHlavicky(); pozadej(); }
  window.addEventListener("scroll", priScrollu, { passive: true });
  window.addEventListener("resize", priScrollu);
  stavHlavicky(); pozadej();

  /* ---------- Čísla v pásu vzdáleností: dopočítají se od 0 ---------- */
  function countUp(el, cil) {
    if (malePohyby) { el.textContent = cil; return; }
    var zacatek = null, trvani = 900;
    function krok(t) {
      if (!zacatek) zacatek = t;
      var p = clamp((t - zacatek) / trvani, 0, 1);
      el.textContent = Math.round(ease(p) * cil);
      if (p < 1) requestAnimationFrame(krok);
    }
    requestAnimationFrame(krok);
  }

  /* ---------- Objevování obsahu: jednou se ukáže a zůstane ---------- */
  var reveal = $$("[data-reveal]");
  function ukazOkamzite(el) {
    el.classList.add("bez-animace", "is-in");
    var cislo = $(".cislo__num", el);
    if (cislo && !cislo.dataset.started) { cislo.dataset.started = "1"; cislo.textContent = cislo.getAttribute("data-cil"); }
  }
  if ("IntersectionObserver" in window && !malePohyby) {
    // prvky už viditelné při načtení (na obrazovce nebo nad ní) se ukážou hned, bez animace
    var zbyva = [];
    reveal.forEach(function (el) {
      if (el.getBoundingClientRect().top <= window.innerHeight) ukazOkamzite(el);
      else zbyva.push(el);
    });
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        $$(".bez-animace").forEach(function (el) { el.classList.remove("bez-animace"); });
      });
    });
    var io = new IntersectionObserver(function (zaznamy) {
      zaznamy.forEach(function (z) {
        if (!z.isIntersecting) return;
        z.target.classList.add("is-in"); // zůstává viditelné napořád, netoggluje se zpět
        var cislo = $(".cislo__num", z.target);
        if (cislo && !cislo.dataset.started) { cislo.dataset.started = "1"; countUp(cislo, +cislo.getAttribute("data-cil")); }
        io.unobserve(z.target);
      });
    }, { rootMargin: "-8% 0px -8% 0px", threshold: 0.12 });
    zbyva.forEach(function (el) { io.observe(el); });
  } else {
    reveal.forEach(function (el) { el.classList.add("is-in"); });
    $$(".cislo__num").forEach(function (el) { el.textContent = el.getAttribute("data-cil"); });
  }

  /* ---------- Otázky a odpovědi: plynulé rozbalování ---------- */
  $$(".faq details").forEach(function (det) {
    var sum = $("summary", det), panel = $("p", det);
    if (!sum || !panel || malePohyby) return;
    sum.addEventListener("click", function (ev) {
      ev.preventDefault();
      if (!det.hasAttribute("open")) {
        det.setAttribute("open", "");
        panel.style.maxHeight = "0px";
        requestAnimationFrame(function () { panel.style.maxHeight = panel.scrollHeight + "px"; });
      } else {
        panel.style.maxHeight = panel.scrollHeight + "px";
        requestAnimationFrame(function () { panel.style.maxHeight = "0px"; });
        panel.addEventListener("transitionend", function te() {
          det.removeAttribute("open"); panel.style.maxHeight = "";
          panel.removeEventListener("transitionend", te);
        });
      }
    });
  });

  /* ---------- Otázky: zobrazit všechny (mobil, tablet) ---------- */
  var faqExtra = $(".faq__extra"), faqTlacitko = $("[data-faq-vice]"), faqViceWrap = $("[data-faq-vice-wrap]");
  if (faqExtra && faqTlacitko) {
    faqTlacitko.addEventListener("click", function () {
      faqExtra.style.maxHeight = faqExtra.scrollHeight + "px";
      faqTlacitko.setAttribute("aria-expanded", "true");
      if (faqViceWrap) faqViceWrap.style.display = "none";
    });
  }

  /* ---------- Tlačítko „Poptat odvoz“ u letiště: zaškrtne odvoz v poptávce ---------- */
  $$("[data-odvoz-tlacitko]").forEach(function (b) {
    b.addEventListener("click", function () {
      var cb = $("#f-odvoz");
      if (cb) cb.checked = true;
    });
  });

  /* ---------- Plovoucí tlačítko schovat u formuláře ---------- */
  var cileSchovat = $$("#poptavka, .paticka");
  if (cileSchovat.length && "IntersectionObserver" in window) {
    var viditelne = new Set();
    var io3 = new IntersectionObserver(function (zaznamy) {
      zaznamy.forEach(function (z) { if (z.isIntersecting) viditelne.add(z.target); else viditelne.delete(z.target); });
      document.body.classList.toggle("u-formulare", viditelne.size > 0);
    });
    cileSchovat.forEach(function (c) { io3.observe(c); });
  }

  /* ---------- Týdny na kartách apartmánů ---------- */
  var radky = $$("[data-tydny]");
  if (radky.length) {
    nactiRezervace().then(function () {
      radky.forEach(function (radek) {
        var apt = radek.getAttribute("data-tydny");
        var rok = String(V.letniSezona || new Date().getFullYear() + 1);
        var dnesIso = iso(new Date());
        var start = dnesIso > rok + "-06-01" ? dnesIso : rok + "-06-01";
        var tydny = soboty(start, rok + "-09-24");
        radek.innerHTML = "";
        tydny.forEach(function (s) {
          var obs = !rezervaceChyba && tydenObsazeny(apt, s);
          var b = document.createElement(obs ? "span" : "a");
          b.className = "tyden " + (rezervaceChyba ? "tyden--nezname" : obs ? "tyden--obsazeno" : "tyden--volno");
          b.textContent = kratce(s);
          var cena = cenaTydne(apt, s);
          b.title = dlouze(s) + " " + (T.az || "až") + " " + dlouze(plusDny(s, 7)) + (rezervaceChyba ? (T.tyden_nezname || " · volno vám ověříme") : obs ? (T.tyden_obsazeno || " · obsazeno") : (T.tyden_volno || " · volno") + (cena ? " · " + kc(cena) : ""));
          if (!obs) b.href = "./?apt=" + apt + "&od=" + iso(s) + "#poptavka";
          radek.appendChild(b);
        });
      });
    });
  }

  var M = T.mail || {}; // štítky pro text poptávky (e-mail/WhatsApp záloha)
  function textPoptavky(data, aptNazev) {
    return [
      M.nadpis || "Nezávazná poptávka z webu apartmanyvir.cz", "",
      (M.apartman || "Apartmán") + ": " + aptNazev,
      (M.prijezd || "Příjezd") + ": " + dlouze(d(data.prijezd)) + " " + (M.sobota_zkr || "(sobota)"),
      (M.odjezd || "Odjezd") + ": " + dlouze(d(data.odjezd)) + " " + (M.sobota_zkr || "(sobota)"),
      (M.dospeli || "Dospělí") + ": " + data.dospeli + ", " + (M.deti || "děti") + ": " + (data.deti || 0) + (data.vek_deti ? " (" + (M.vek || "věk") + ": " + data.vek_deti + ")" : ""),
      (M.mazlicek || "Domácí mazlíček") + ": " + (data.mazlicek ? (M.ano || "ano") : (M.ne || "ne")),
      (M.odvoz || "Odvoz z letiště") + ": " + (data.odvoz ? (M.ano || "ano") : (M.ne || "ne")), "",
      (M.jmeno || "Jméno") + ": " + data.jmeno, (M.email || "E-mail") + ": " + data.email, (M.telefon || "Telefon") + ": " + (data.telefon || "-"), "",
      data.zprava || ""
    ].join("\n");
  }
  function predmetPoptavky(aptNazev, prijezd) {
    return (M.predmet || "Poptávka") + " " + aptNazev + " " + (M.predmet_od || "od") + " " + dlouze(d(prijezd));
  }

  /* ---------- Poptávkový formulář ---------- */
  var form = $("#poptavka-form");
  if (form) {
    var selPrijezd = $("#f-prijezd", form), selApt = $("#f-apt", form), selTydny = $("#f-tydny", form);
    var inpDeti = $("#f-deti", form), poleVek = $("#pole-vek", form);
    function prepniVek() { if (poleVek) poleVek.style.display = (+((inpDeti && inpDeti.value) || 0) > 0) ? "" : "none"; }
    if (inpDeti) { inpDeti.addEventListener("input", prepniVek); prepniVek(); }
    var zitra = iso(plusDny(new Date(), 1));
    soboty(zitra > ROZSAH.od ? zitra : ROZSAH.od, ROZSAH.do).forEach(function (s) {
      var o = document.createElement("option");
      o.value = iso(s);
      o.textContent = (T.sobota || "sobota") + " " + dlouze(s);
      selPrijezd.appendChild(o);
    });
    var odjezdInfo = $("#f-odjezd-info", form);
    // obsazené soboty u vybraného apartmánu nejde vybrat
    function oznacObsazene() {
      var apt = selApt.value;
      Array.prototype.forEach.call(selPrijezd.options, function (o) {
        if (!o.value) return;
        var obs = apt && rezervace ? tydenObsazeny(apt, d(o.value)) : false;
        o.disabled = obs;
        o.textContent = (T.sobota || "sobota") + " " + dlouze(d(o.value)) + (obs ? (T.obsazeno_zavorka || " (obsazeno)") : "");
      });
      if (selPrijezd.selectedOptions[0] && selPrijezd.selectedOptions[0].disabled) selPrijezd.value = "";
    }
    function terminObsazeny() {
      var apt = selApt.value;
      if (!apt || !selPrijezd.value || !rezervace) return false;
      var t = +selTydny.value || 1, s = d(selPrijezd.value);
      for (var i = 0; i < t; i++) if (tydenObsazeny(apt, plusDny(s, 7 * i))) return true;
      return false;
    }
    function prepocti() {
      odjezdInfo.style.color = "";
      if (!selPrijezd.value) { odjezdInfo.textContent = T.odjezd_vzdy || "Odjezd vždy v sobotu."; return; }
      if (terminObsazeny()) {
        odjezdInfo.textContent = T.termin_obsazeny_info || "V tomto termínu je apartmán už obsazený. Vyberte prosím jiný termín, jiný apartmán nebo kratší pobyt.";
        odjezdInfo.style.color = "var(--cervena)";
        return;
      }
      var t = +selTydny.value || 1, s = d(selPrijezd.value), konec = plusDny(s, 7 * t);
      var apt = selApt.value, suma = 0, naDotaz = false;
      for (var i = 0; i < t; i++) { var c = cenaTydne(apt, plusDny(s, 7 * i)); if (c) suma += c; else naDotaz = true; }
      var txt = (T.odjezd_v_sobotu || "Odjezd v sobotu") + " " + dlouze(konec) + ".";
      if (apt && suma && !naDotaz) txt += (T.cena_orientacni || " Orientační cena:") + " " + kc(suma) + ".";
      else if (apt && naDotaz) txt += T.cena_na_dotaz || " Cena v tomto termínu na dotaz.";
      if (rezervaceChyba) txt += T.obsazenost_chyba_info || " Obsazenost se teď nepodařilo načíst, volno vám ověříme.";
      odjezdInfo.textContent = txt;
    }
    [selPrijezd, selTydny].forEach(function (el) { el.addEventListener("change", prepocti); });
    selApt.addEventListener("change", function () { oznacObsazene(); prepocti(); });
    nactiRezervace().then(function () { oznacObsazene(); prepocti(); });
    // předvyplnění z odkazu (?apt=1&od=2027-06-05)
    var q = new URLSearchParams(window.location.search);
    if (q.get("apt")) selApt.value = q.get("apt");
    if (q.get("od")) selPrijezd.value = q.get("od");
    prepocti();

    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var hl = $(".formular__hlaska", form);
      hl.className = "formular__hlaska";
      if (!form.checkValidity()) { form.reportValidity(); return; }
      if (terminObsazeny()) {
        hl.classList.add("chyba");
        hl.textContent = T.termin_obsazeny_chyba || "Vybraný termín je u tohoto apartmánu obsazený. Vyberte prosím jiný termín nebo apartmán.";
        return;
      }
      var data = {};
      new FormData(form).forEach(function (v, k) { data[k] = v; });
      if (data.web) return; // pole proti robotům
      data.odjezd = iso(plusDny(d(data.prijezd), 7 * (+data.tydny || 1)));
      var aptNazev = data.apartman ? V.apartmany[data.apartman].nazev : (T.host_neurcen || "Je mi to jedno, poraďte");
      if (V.poptavkaUrl) {
        var tlacitko = form.querySelector('[type="submit"]');
        if (tlacitko) tlacitko.disabled = true;
        hl.classList.add("ok");
        hl.textContent = T.odesilame || "Odesíláme poptávku…";
        // čekáme na potvrzení, že se poptávka opravdu zapsala; jinak nabídneme e-mail a WhatsApp
        (TEST === "poptavka" ? Promise.reject(new Error("test: poptávka neodešla")) : casLimit(V.poptavkaUrl, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(data) }, 25000))
          .then(function (r) { if (!r.ok) throw new Error("skript " + r.status); return r.json(); })
          .then(function (j) {
            if (!j || !j.ok) throw new Error("skript nepotvrdil zápis");
            udalost("generate_lead", { apartman: data.apartman || "neurceno", tydnu: +data.tydny || 1, odvoz: data.odvoz ? "ano" : "ne" });
            hl.className = "formular__hlaska ok";
            hl.textContent = T.poptavka_ok || "Děkujeme, poptávka odešla. Ozveme se vám e-mailem nebo telefonem. Termín platí až po našem potvrzení.";
            form.reset(); prepocti(); prepniVek();
          })
          .catch(function (e) {
            if (window.console) console.warn("Poptávka se nezapsala, nabízím e-mail a WhatsApp.", e);
            udalost("poptavka_neodesla", { apartman: data.apartman || "neurceno" });
            var text = textPoptavky(data, aptNazev);
            var mail = "mailto:" + V.kontakt.email + "?subject=" + encodeURIComponent(predmetPoptavky(aptNazev, data.prijezd)) + "&body=" + encodeURIComponent(text);
            var wa = "https://wa.me/" + V.kontakt.telefon.replace(/\D/g, "") + "?text=" + encodeURIComponent(text);
            hl.className = "formular__hlaska chyba";
            hl.innerHTML = (T.poptavka_chyba_html || "<strong>Poptávku se teď nepodařilo odeslat.</strong> Aby se neztratila, pošlete ji prosím jedním kliknutím, vyplněné údaje už jsou připravené:")
              + '<span class="formular__zaloha"><a class="btn btn--azur btn--maly" href="' + mail + '">' + (T.odeslat_mailem || "Odeslat e-mailem") + '</a>'
              + '<a class="btn btn--obrys btn--maly" href="' + wa + '" target="_blank" rel="noopener">' + (T.poslat_whatsapp || "Poslat přes WhatsApp") + '</a></span>';
          })
          .then(function () { if (tlacitko) tlacitko.disabled = false; });
      } else {
        window.location.href = "mailto:" + V.kontakt.email + "?subject=" + encodeURIComponent(predmetPoptavky(aptNazev, data.prijezd)) + "&body=" + encodeURIComponent(textPoptavky(data, aptNazev));
        hl.classList.add("ok");
        hl.textContent = T.mail_otevren || "Otevřeli jsme vám předvyplněný e-mail. Stačí ho odeslat.";
      }
    });
  }

  /* ---------- Cookies a mapa ---------- */
  var KLIC = "vir-souhlas";
  function ulozeno() { try { return localStorage.getItem(KLIC); } catch (e) { return null; } }
  function uloz(v) { try { localStorage.setItem(KLIC, v); } catch (e) {} }
  var lista = $(".cookies");
  function nactiMapu() {
    var r = $(".mapa__ramec");
    if (!r || $("iframe", r)) return;
    var f = document.createElement("iframe");
    f.title = "Mapa: Marina IV 21, Vir";
    f.loading = "lazy";
    f.src = "https://www.openstreetmap.org/export/embed.html?bbox=15.0765%2C44.3050%2C15.0945%2C44.3135&layer=mapnik&marker=44.30928%2C15.085458";
    r.appendChild(f);
    var n = $(".mapa__nacist", r); if (n) n.remove();
  }
  function spustAnalytiku() {
    var id = V.ga4Id;
    if (!id || window.__gaNacteno) return;
    window["ga-disable-" + id] = false;
    window.__gaNacteno = true;
    var sc = document.createElement("script");
    sc.async = true;
    sc.src = "https://www.googletagmanager.com/gtag/js?id=" + id;
    document.head.appendChild(sc);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag("js", new Date());
    window.gtag("config", id, { allow_google_signals: false, allow_ad_personalization_signals: false });
  }
  function vypniAnalytiku() {
    if (!V.ga4Id) return;
    window["ga-disable-" + V.ga4Id] = true;
    var domena = location.hostname.replace(/^www\./, "");
    document.cookie.split(";").forEach(function (c) {
      var n = c.split("=")[0].trim();
      if (n.indexOf("_ga") === 0) {
        ["", "; domain=" + domena, "; domain=." + domena].forEach(function (d) {
          document.cookie = n + "=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/" + d;
        });
      }
    });
  }
  function odlozeno() { try { return sessionStorage.getItem("vir-souhlas-pozdeji"); } catch (e) { return null; } }
  if (lista && !ulozeno() && !odlozeno()) lista.classList.add("je-videt");
  // křížek: lištu zavře bez volby (nic se nenačte), znovu se ukáže při další návštěvě
  $$("[data-cookies-zavrit]").forEach(function (b) {
    b.addEventListener("click", function () {
      try { sessionStorage.setItem("vir-souhlas-pozdeji", "1"); } catch (e) {}
      if (lista) lista.classList.remove("je-videt");
    });
  });
  if (ulozeno() === "ano") { nactiMapu(); spustAnalytiku(); }
  $$("[data-souhlas]").forEach(function (b) {
    b.addEventListener("click", function () {
      var v = b.getAttribute("data-souhlas");
      uloz(v); if (lista) lista.classList.remove("je-videt");
      if (v === "ano") { nactiMapu(); spustAnalytiku(); } else vypniAnalytiku();
    });
  });
  $$("[data-nacist-mapu]").forEach(function (b) { b.addEventListener("click", nactiMapu); });
  $$("[data-cookies-nastaveni]").forEach(function (b) { b.addEventListener("click", function () { if (lista) lista.classList.add("je-videt"); }); });

  /* ---------- Galerie (lightbox) ---------- */
  var odkazy = $$(".galerie a");
  var WEBP = (function () { try { return document.createElement("canvas").toDataURL("image/webp").indexOf("data:image/webp") === 0; } catch (e) { return false; } })();
  if (odkazy.length) {
    var lb = document.createElement("div");
    lb.className = "lightbox"; lb.setAttribute("role", "dialog"); lb.setAttribute("aria-modal", "true");
    lb.innerHTML = '<img alt=""><p></p><button class="lb-zavrit" aria-label="' + (T.zavrit || "Zavřít") + '">×</button><button class="lb-pred" aria-label="' + (T.predchozi || "Předchozí") + '">‹</button><button class="lb-dal" aria-label="' + (T.dalsi || "Další") + '">›</button>';
    document.body.appendChild(lb);
    var idx = 0, img = $("img", lb), pop = $("p", lb);
    function ukaz(i) {
      idx = (i + odkazy.length) % odkazy.length;
      var a = odkazy[idx], m = $("img", a);
      // velká fotka v úspornějším WebP (soubor .webp vedle .jpg generuje build.py), starší prohlížeče dostanou JPG
      img.src = WEBP ? a.href.replace(/\.jpe?g$/i, ".webp") : a.href; img.alt = m.alt; pop.textContent = m.alt;
      lb.classList.add("je-videt");
    }
    odkazy.forEach(function (a, i) { a.addEventListener("click", function (ev) { ev.preventDefault(); ukaz(i); }); });
    $(".lb-zavrit", lb).addEventListener("click", function () { lb.classList.remove("je-videt"); });
    $(".lb-pred", lb).addEventListener("click", function () { ukaz(idx - 1); });
    $(".lb-dal", lb).addEventListener("click", function () { ukaz(idx + 1); });
    lb.addEventListener("click", function (ev) { if (ev.target === lb) lb.classList.remove("je-videt"); });
    document.addEventListener("keydown", function (ev) {
      if (!lb.classList.contains("je-videt")) return;
      if (ev.key === "Escape") lb.classList.remove("je-videt");
      if (ev.key === "ArrowLeft") ukaz(idx - 1);
      if (ev.key === "ArrowRight") ukaz(idx + 1);
    });
  }

  /* ---------- Kalendář apartmánu (půlené soboty) ---------- */
  var kal = $("[data-kalendar]");
  if (kal) {
    var apt = kal.getAttribute("data-kalendar");
    var mesice = [];
    var x = d(ROZSAH.od); x.setDate(1);
    while (x <= d(ROZSAH.do)) { mesice.push(new Date(x)); x.setMonth(x.getMonth() + 1); }
    var posun = 0, naraz = window.innerWidth < 900 ? 1 : 2;
    var obal = $(".kalendare", kal), pred = $("[data-kal-pred]", kal), dal = $("[data-kal-dal]", kal), titul = $("[data-kal-titul]", kal);
    // kalendář začíná aktuálním měsícem
    var DNY = T.dny || ["Po", "Út", "St", "Čt", "Pá", "So", "Ne"];
    var dnes = new Date(); dnes.setHours(0, 0, 0, 0);
    var sezOd = d(ROZSAH.od), sezDo = d(ROZSAH.do);
    function mesic(m) {
      var el = document.createElement("div"); el.className = "mesic";
      var nazev = m.toLocaleDateString((V.mena && V.mena.locale) || "cs-CZ", { month: "long", year: "numeric" });
      el.innerHTML = "<h3>" + nazev + "</h3>";
      var g = document.createElement("div"); g.className = "mesic__mriz";
      DNY.forEach(function (n) { g.insertAdjacentHTML("beforeend", '<div class="dn">' + n + "</div>"); });
      var prvni = (m.getDay() + 6) % 7;
      for (var i = 0; i < prvni; i++) g.insertAdjacentHTML("beforeend", '<div class="den den--prazdny"></div>');
      var dni = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
      for (var den = 1; den <= dni; den++) {
        var dt = new Date(m.getFullYear(), m.getMonth(), den);
        var tato = obsazenaNoc(apt, dt), predchozi = obsazenaNoc(apt, plusDny(dt, -1));
        var K = T.kal || {};
        var t = "volno", popis = K.volno || "volno";
        if (dt < sezOd || dt > sezDo) { t = "mimo"; popis = K.mimo || "mimo sezónu"; }
        else if (rezervaceChyba) { t = "nezname"; popis = K.nezname || "obsazenost se nepodařilo načíst"; }
        else if (tato && predchozi) {
          // výměna hostů ve stejný den = odjezd + příjezd
          var r = rezervace[apt] || [], vymena = r.some(function (x) { return x[0] === iso(dt); });
          t = vymena ? "vymena" : "obsazeno"; popis = vymena ? (K.vymena || "výměna hostů, obsazeno") : (K.obsazeno || "obsazeno");
        }
        else if (tato) { t = "prijezd"; popis = K.prijezd || "dopoledne volno, od odpoledne obsazeno (příjezd)"; }
        else if (predchozi) { t = "odjezd"; popis = K.odjezd || "do dopoledne obsazeno (odjezd), pak volno"; }
        var cl = "den den--" + t + (dt < dnes ? " den--minulost" : "");
        g.insertAdjacentHTML("beforeend", '<div class="' + cl + '" title="' + dlouze(dt) + ": " + popis + '"><span>' + den + "</span></div>");
      }
      el.appendChild(g);
      return el;
    }
    function vykresli() {
      obal.innerHTML = "";
      for (var i = 0; i < naraz && posun + i < mesice.length; i++) obal.appendChild(mesic(mesice[posun + i]));
      pred.disabled = posun <= 0;
      dal.disabled = posun + naraz >= mesice.length;
      if (titul) titul.textContent = (T.sezona || "Sezóna") + " " + mesice[0].getFullYear();
    }
    pred.addEventListener("click", function () { posun = Math.max(0, posun - 1); vykresli(); });
    dal.addEventListener("click", function () { posun = Math.min(mesice.length - naraz, posun + 1); vykresli(); });
    nactiRezervace().then(vykresli);
  }

  /* ---------- Kontaktní údaje z nastavení ---------- */
  $$("[data-tel]").forEach(function (a) { a.textContent = V.kontakt.telefon; a.href = "tel:" + V.kontakt.telefon.replace(/\s/g, ""); });
  $$("[data-mail]").forEach(function (a) { a.textContent = V.kontakt.email; a.href = "mailto:" + V.kontakt.email; });

  /* ---------- Ukázkový štítek ---------- */
  nactiRezervace().then(function () {
    if (jeUkazka) $$("[data-ukazka]").forEach(function (el) { el.textContent = T.ukazka_data || "ukázková data"; el.hidden = false; });
    if (rezervaceChyba) $$("[data-ukazka]").forEach(function (el) {
      el.textContent = el.closest(".tydny__nadpis") ? (T.nenacteno || "nenačteno") : (T.obsazenost_selhala || "Obsazenost se teď nepodařilo načíst. Poptat můžete jakýkoli termín, volno vám ověříme.");
      el.hidden = false;
    });
  });
})();
