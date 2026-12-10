/* =========================================================
   Apartmány Vir · formulář pro recenzi po pobytu (stránka /recenze)
   Z odpovědí se průběžně skládá text recenze. Host ho může upravit,
   odeslat majitelům a zkopírovat do Map Google.
   ========================================================= */
(function () {
  "use strict";
  var V = window.VIR || {};
  var form = document.getElementById("recenze-form");
  if (!form) return;
  var $ = function (s, k) { return (k || document).querySelector(s); };
  var $$ = function (s, k) { return Array.prototype.slice.call((k || document).querySelectorAll(s)); };
  var pole = document.getElementById("r-text");
  var hlaska = $(".formular__hlaska", form);
  var upraveno = false;

  function udalost(nazev, parametry) {
    try { if (window.__gaNacteno && typeof window.gtag === "function") window.gtag("event", nazev, parametry || {}); } catch (e) {}
  }

  var MESICE = ["v lednu", "v únoru", "v březnu", "v dubnu", "v květnu", "v červnu", "v červenci", "v srpnu", "v září", "v říjnu", "v listopadu", "v prosinci"];
  var MESICE_1 = ["leden", "únor", "březen", "duben", "květen", "červen", "červenec", "srpen", "září", "říjen", "listopad", "prosinec"];
  var DELKA = { "1": "týden", "2": "dva týdny", "3": "tři týdny", "4": "čtyři týdny" };
  var SKYM = { deti: "s dětmi", par: "ve dvou", pratele: "s přáteli", rodina: "s celou rodinou" };
  var DOPORUCIT = { deti: "rodinám s malými dětmi", pary: "párům", pratele: "partě přátel", pes: "všem, kdo cestují se psem" };

  function hodnota(nazev) { var el = form.elements[nazev]; return el ? String(el.value || "").trim() : ""; }
  function zaskrtnute(nazev) { return $$('[name="' + nazev + '"]:checked', form).map(function (el) { return el.value; }); }
  function vybrane(nazev) { var el = $('[name="' + nazev + '"]:checked', form); return el ? el.value : ""; }
  function velke(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function veta(s) { s = String(s || "").trim().replace(/\s+/g, " "); if (!s) return ""; s = velke(s); return /[.!?…]$/.test(s) ? s : s + "."; }
  function spoj(seznam) { return seznam.length < 2 ? (seznam[0] || "") : seznam.slice(0, -1).join(", ") + " i " + seznam[seznam.length - 1]; }

  /* Složí text recenze z odpovědí */
  function slozText() {
    var apt = hodnota("apartman"), mesic = hodnota("mesic"), rok = hodnota("rok");
    var delka = DELKA[hodnota("delka")] || "", skym = vybrane("skym"), pes = !!$('[name="pes"]:checked', form);
    var deti = skym === "deti";
    var vety = [];

    // 1) úvod: kdy, kde, s kým
    var kde = apt ? "v Apartmánu " + apt + " na ostrově Vir" : "v Apartmánech Vir";
    var sKym = [];
    if (SKYM[skym]) sKym.push(SKYM[skym]);
    if (pes) sKym.push(sKym.length ? "s pejskem" : "s naším pejskem");
    var kdy = mesic ? MESICE[+mesic - 1] + (rok ? " " + rok : "") : "";
    var uvod = (kdy ? kdy + " jsme strávili " : "Strávili jsme ") + (delka || "dovolenou") + " " + kde + (sKym.length ? " " + sKym.join(" a ") : "");
    vety.push(veta(uvod));

    // 2) co se líbilo
    var libilo = zaskrtnute("libilo");
    var TEXTY = {
      more: "Moře je jen pár kroků od domu",
      zalivy: deti ? "Děti si užívaly klidnou vodu v zálivech z kamenů" : "V zálivech z kamenů je klidná voda, ideální na koupání",
      klid: "Kolem domu je příjemný klid",
      cistota: "Apartmán byl čistý a připravený",
      vybaveni: "Apartmán je dobře vybavený, nic nám nechybělo",
      klima: "V horkých dnech se hodila klimatizace",
      dvur: "Večery jsme trávili na dvoře u grilu",
      zdarma: "Hodně jsme využívali paddleboardy, kola a lehátka, které jsou zdarma",
      parkovani: "Parkování u pláže bylo praktické",
      komunikace: "S majiteli jsme se domluvili rychle a česky",
      vylety: "Z ostrova se dá vyrazit na výlety, třeba do Zadaru",
      cena: "Za tu cenu jsme byli moc spokojení"
    };
    libilo.forEach(function (k) { if (TEXTY[k]) vety.push(veta(TEXTY[k])); });

    // 3) vlastní slova hosta
    var radost = hodnota("radost");
    if (radost) vety.push(veta(radost));
    var tip = hodnota("tip");
    if (tip) vety.push("Tip pro další hosty: " + veta(tip).charAt(0).toLowerCase() + veta(tip).slice(1));

    // 4) komu doporučit a návrat
    var komu = zaskrtnute("doporucit").map(function (k) { return DOPORUCIT[k]; }).filter(Boolean);
    if (komu.length) vety.push("Doporučujeme hlavně " + spoj(komu) + ".");
    var vratit = vybrane("vratit");
    if (vratit === "ano") vety.push("Určitě se vrátíme.");
    else if (vratit === "mozna") vety.push("Rádi bychom se sem vrátili.");

    return vety.join(" ");
  }

  function obnov() {
    if (!upraveno) pole.value = slozText();
    $("#r-znovu").hidden = !upraveno;
  }
  form.addEventListener("input", function (ev) { if (ev.target !== pole) obnov(); });
  form.addEventListener("change", function (ev) { if (ev.target !== pole) obnov(); });
  pole.addEventListener("input", function () { upraveno = true; $("#r-znovu").hidden = false; });
  $("#r-znovu").addEventListener("click", function () {
    if (!window.confirm || window.confirm("Text se složí znovu z odpovědí a vaše ruční úpravy se ztratí. Pokračovat?")) { upraveno = false; obnov(); }
  });

  // předvyplnění z odkazu (?apt=3)
  var q = new URLSearchParams(window.location.search);
  if (/^[123]$/.test(q.get("apt") || "")) form.elements.apartman.value = q.get("apt");
  obnov();

  /* Zkopírování textu a Mapy Google */
  function zkopiruj(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (ok, chyba) {
      var t = document.createElement("textarea");
      t.value = text; t.setAttribute("readonly", ""); t.style.position = "absolute"; t.style.left = "-9999px";
      document.body.appendChild(t); t.select();
      try { document.execCommand("copy") ? ok() : chyba(); } catch (e) { chyba(e); }
      document.body.removeChild(t);
    });
  }
  function ukazStav(el, text) {
    var s = (el.closest(".rf-akce, .rf-google-dole") || el.parentNode).querySelector(".recenze-stav");
    if (s) { s.textContent = text; s.hidden = false; }
  }
  $$("[data-kopirovat]").forEach(function (b) {
    b.addEventListener("click", function () {
      zkopiruj(pole.value).then(function () { ukazStav(b, "Text je zkopírovaný."); }, function () { ukazStav(b, "Kopírování nevyšlo, označte text v poli a zkopírujte ho ručně."); });
    });
  });
  $$("[data-google]").forEach(function (a) {
    a.href = V.googleRecenzeUrl || a.href;
    a.addEventListener("click", function () {
      udalost("recenze_google", {});
      zkopiruj(pole.value).then(function () { ukazStav(a, "Text je zkopírovaný, v Mapách Google ho vložte do pole recenze (podržet prst nebo Ctrl+V)."); }, function () {});
    });
  });

  /* Odeslání majitelům */
  form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    hlaska.className = "formular__hlaska";
    var text = pole.value.trim();
    var zverejnit = !!form.elements.zverejnit.checked;
    if (form.elements.web && form.elements.web.value) return; // pole proti robotům
    if (text.length < 20) { hlaska.classList.add("chyba"); hlaska.textContent = "Odpovězte prosím aspoň na pár otázek, ať je z čeho složit recenzi."; return; }
    if (zverejnit && !hodnota("podpis")) { hlaska.classList.add("chyba"); hlaska.textContent = "Pro zveřejnění na webu vyplňte prosím podpis, třeba „Jana z Brna“."; form.elements.podpis.focus(); return; }

    var mesic = hodnota("mesic");
    var data = {
      typ: "recenze",
      podpis: hodnota("podpis"),
      apartman: hodnota("apartman"),
      termin: mesic ? MESICE_1[+mesic - 1] + " " + hodnota("rok") : hodnota("rok"),
      delka: DELKA[hodnota("delka")] || "",
      skym: SKYM[vybrane("skym")] || "",
      pes: !!$('[name="pes"]:checked', form),
      hvezdy: vybrane("hvezdy"),
      vratit: { ano: "ano", mozna: "možná", ne: "ne" }[vybrane("vratit")] || "",
      text: text,
      zlepsit: hodnota("zlepsit"),
      zverejnit: zverejnit
    };
    var tlacitko = form.querySelector('[type="submit"]');
    tlacitko.disabled = true;
    hlaska.className = "formular__hlaska ok";
    hlaska.textContent = "Odesíláme…";

    var cesta = V.poptavkaUrl
      ? fetch(V.poptavkaUrl, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(data) })
          .then(function (r) { if (!r.ok) throw new Error("skript " + r.status); return r.json(); })
          .then(function (j) { if (!j || !j.ok) throw new Error("skript nepotvrdil zápis"); })
      : Promise.reject(new Error("chybí adresa skriptu"));

    cesta.then(function () {
      udalost("recenze_odeslana", { hvezdy: data.hvezdy || "neuvedeno", zverejnit: zverejnit ? "ano" : "ne" });
      hlaska.className = "formular__hlaska ok";
      hlaska.textContent = "Děkujeme, recenze odešla majitelům.";
      var dik = document.getElementById("recenze-dik");
      dik.hidden = false;
      dik.scrollIntoView({ behavior: "smooth", block: "center" });
    }).catch(function (e) {
      if (window.console) console.warn("Recenze se neodeslala, nabízím e-mail a WhatsApp.", e);
      var zprava = "Recenze pobytu v Apartmánech Vir\n\n" + text
        + "\n\nPodpis: " + (data.podpis || "-")
        + "\nApartmán: " + (data.apartman || "-") + ", termín: " + (data.termin || "-")
        + "\nHodnocení: " + (data.hvezdy ? data.hvezdy + " z 5" : "-")
        + "\nZveřejnit na webu: " + (zverejnit ? "ano" : "ne")
        + (data.zlepsit ? "\n\nCo zlepšit (jen pro majitele): " + data.zlepsit : "");
      var mail = "mailto:" + (V.kontakt && V.kontakt.email) + "?subject=" + encodeURIComponent("Recenze pobytu") + "&body=" + encodeURIComponent(zprava);
      var wa = "https://wa.me/" + ((V.kontakt && V.kontakt.telefon) || "").replace(/\D/g, "") + "?text=" + encodeURIComponent(zprava);
      hlaska.className = "formular__hlaska chyba";
      hlaska.innerHTML = "<strong>Recenzi se teď nepodařilo odeslat.</strong> Pošlete ji prosím jedním kliknutím, text už je připravený:"
        + '<span class="formular__zaloha"><a class="btn btn--azur btn--maly" href="' + mail + '">Odeslat e-mailem</a>'
        + '<a class="btn btn--obrys btn--maly" href="' + wa + '" target="_blank" rel="noopener">Poslat přes WhatsApp</a></span>';
    }).then(function () { tlacitko.disabled = false; });
  });
})();
