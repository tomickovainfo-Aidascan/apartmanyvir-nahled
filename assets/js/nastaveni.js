/* =========================================================
   NASTAVENÍ WEBU · vše, co se bude měnit, je tady.
   ========================================================= */
window.VIR = {
  kontakt: {
    jmeno: "Soňa Veselá",
    telefon: "+420 777 779 189",
    email: "ulicamarina@seznam.cz",
    adresa: "Marina IV 21, 23234 Vir, Chorvatsko"
  },

  /* Napojení na Google Kalendář (Apps Script web app).
     Dokud je prázdné, web ukazuje ukázkovou obsazenost.
     Očekávaný formát odpovědi (JSON):
     { "1": [["2027-07-03","2027-07-17"]], "2": [...], "3": [...] }
     Datum "od" = den příjezdu, "do" = den odjezdu (obojí sobota). */
  kalendarUrl: "https://script.google.com/macros/s/AKfycbzV2wZeN2gw8gAXLJjWYGkP4KzOYxuB3aGHFnkGmVn4mHjlIn9dwhsBLk_az_1Un0yo/exec",

  /* Obsazenost přímo z Google Kalendáře (hlavní cesta, spolehlivější než Apps Script).
     Kalendáře musí být veřejné v režimu „Zobrazovat pouze informace o dostupnosti“,
     názvy událostí ani jména hostů se na web nedostanou.
     Klíč je v Google Cloud omezený jen na tento web a jen na Google Calendar API.
     Když Google neodpoví, web zkusí záložně kalendarUrl výše.
     Předběžný termín (čeká se na zálohu): v události nastavit „Zobrazit jako: Volný“. */
  googleKalendar: {
    klic: "AIzaSyD-aTAmDYk_ZwjFwyjgT7k3e2euj_5kOPU",
    kalendare: {
      1: "02625d01009ef8495c7937152ff5d966c640a7921f7ff8de9f98eac4ef09729d@group.calendar.google.com", // Apartmán 1 Vir
      2: "711ebb261ba7f981c22c560fcad9ac809a7c150c1cfcbc4aebfe405537fe4cb8@group.calendar.google.com", // Apartmán 2 Vir
      3: "48b7d3ca8b70b2d16ee6726fa90cbaf2e68a405c853941ba740317c11ed3aba1@group.calendar.google.com"  // Apartmán 3 Vir
    }
  },

  /* Kam se odesílá poptávka (Apps Script web app).
     Dokud je prázdné, otevře se návštěvníkovi předvyplněný e-mail. */
  poptavkaUrl: "https://script.google.com/macros/s/AKfycbzV2wZeN2gw8gAXLJjWYGkP4KzOYxuB3aGHFnkGmVn4mHjlIn9dwhsBLk_az_1Un0yo/exec",

  /* Google Analytics 4: ID měření (G-XXXXXXXXXX).
     Načte se jen po souhlasu návštěvníka na liště cookies. Prázdné = vypnuto. */
  ga4Id: "G-0VEQ3HJTXF",

  /* Kalendář a poptávka: od aktuálního měsíce do konce roku uvedeného níže.
     Prázdné "do" = automaticky do konce příštího roku. */
  rozsah: { do: "" },

  /* Rok léta, jehož týdny ukazují karty apartmánů na úvodní stránce */
  letniSezona: 2027,

  /* Ceny za týden (sobota až sobota), Kč. null = na dotaz */
  ceny: {
    1: { cervenZari: 18500, cervenecSrpen: 23700 },
    2: { cervenZari: 18500, cervenecSrpen: 23700 },
    3: { cervenZari: 25000, cervenecSrpen: 30000 }
  },

  apartmany: {
    1: { nazev: "Apartmán 1", osob: 4, url: "apartman-1" },
    2: { nazev: "Apartmán 2", osob: 4, url: "apartman-2" },
    3: { nazev: "Apartmán 3", osob: 6, url: "apartman-3" }
  },

  /* UKÁZKOVÁ OBSAZENOST · jen pro náhled vzhledu, po napojení kalendáře se nepoužije */
  ukazkoveRezervace: {
    1: [["2027-07-03", "2027-07-17"], ["2027-08-07", "2027-08-21"]],
    2: [["2027-07-10", "2027-07-24"], ["2027-08-14", "2027-08-28"]],
    3: [["2027-06-26", "2027-07-10"], ["2027-07-31", "2027-08-14"]]
  }
};
