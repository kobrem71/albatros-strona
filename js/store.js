// Warstwa danych: jeśli Firebase jest skonfigurowany -> Firestore (wspólne dla
// wszystkich). Jeśli nie -> localStorage (tryb demo, tylko na tym urządzeniu).

import { FIREBASE_CONFIG, isFirebaseConfigured } from "./firebase-config.js?v=52";

const DEMO_SIGNUPS_KEY = "albatros_demo_signups_v1";
const DEMO_EVENTS_KEY = "albatros_demo_events_v1";
const DEMO_PLAYER_CARD_STATS_KEY = "albatros_demo_player_card_stats_v1";
const DEMO_TACTIC_KEY = "albatros_demo_tactic_v1";
const DEMO_MESSAGES_KEY = "albatros_demo_messages_v1";
const DEMO_VISITS_KEY = "albatros_demo_visits_v1";
const DEMO_GABRYSSIM_KEY = "albatros_demo_gabryssim_v1";
const DEMO_TRANSPORTS_KEY = "albatros_demo_transports_v1";
const DEMO_PEOPLE_KEY = "albatros_demo_people_v1";

// Dokument taktyki w jednym kształcie. Starsze zapisy nie mają pól formation
// ani positions — aplikacja traktuje je wtedy jako ustawienie 3-5-2.
function readTactic(d) {
  return {
    slots: d.slots || {},
    formation: d.formation || "",
    positions: d.positions || {},
    published: !!d.published,
  };
}

function readLocal(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || "{}");
  } catch {
    return {};
  }
}
function writeLocal(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

// ---- Tryb demo (localStorage) ----------------------------------------------
function createLocalStore() {
  const signupListeners = new Set();
  const eventListeners = new Set();
  const playerCardStatsListeners = new Set();
  const tacticListeners = new Set();
  const messageListeners = new Set();
  const visitListeners = new Set();
  const gabryssimListeners = new Set();
  const transportListeners = new Set();
  const peopleListeners = new Set();

  function notifySignups() {
    const data = readLocal(DEMO_SIGNUPS_KEY);
    signupListeners.forEach((cb) => cb(data));
  }
  function notifyEvents() {
    const data = readLocal(DEMO_EVENTS_KEY);
    eventListeners.forEach((cb) => cb(data));
  }
  function notifyPlayerCardStats() {
    const data = readLocal(DEMO_PLAYER_CARD_STATS_KEY);
    playerCardStatsListeners.forEach((cb) => cb(data));
  }
  function notifyTactic() {
    const data = readLocal(DEMO_TACTIC_KEY);
    tacticListeners.forEach((cb) => cb(readTactic(data)));
  }
  function notifyMessages() {
    const data = readLocal(DEMO_MESSAGES_KEY);
    const list = Array.isArray(data.list) ? data.list : [];
    messageListeners.forEach((cb) => cb(list));
  }
  function notifyVisits() {
    const data = readLocal(DEMO_VISITS_KEY);
    visitListeners.forEach((cb) => cb(data));
  }
  function notifyGabryssim() {
    const data = readLocal(DEMO_GABRYSSIM_KEY);
    gabryssimListeners.forEach((cb) => cb({ attempts: data.attempts || 0, goals: data.goals || 0 }));
  }
  function notifyPeople() {
    const data = readLocal(DEMO_PEOPLE_KEY);
    peopleListeners.forEach((cb) => cb(data));
  }
  function notifyTransports() {
    const data = readLocal(DEMO_TRANSPORTS_KEY);
    transportListeners.forEach((cb) => cb(data));
  }

  window.addEventListener("storage", (e) => {
    if (e.key === DEMO_SIGNUPS_KEY) notifySignups();
    if (e.key === DEMO_EVENTS_KEY) notifyEvents();
    if (e.key === DEMO_PLAYER_CARD_STATS_KEY) notifyPlayerCardStats();
    if (e.key === DEMO_TACTIC_KEY) notifyTactic();
    if (e.key === DEMO_MESSAGES_KEY) notifyMessages();
    if (e.key === DEMO_VISITS_KEY) notifyVisits();
    if (e.key === DEMO_GABRYSSIM_KEY) notifyGabryssim();
    if (e.key === DEMO_TRANSPORTS_KEY) notifyTransports();
    if (e.key === DEMO_PEOPLE_KEY) notifyPeople();
  });

  return {
    mode: "demo",
    subscribeSignups(cb) {
      cb(readLocal(DEMO_SIGNUPS_KEY));
      signupListeners.add(cb);
      return () => signupListeners.delete(cb);
    },
    subscribeEventMeta(cb) {
      cb(readLocal(DEMO_EVENTS_KEY));
      eventListeners.add(cb);
      return () => eventListeners.delete(cb);
    },
    subscribePlayerCardStats(cb) {
      cb(readLocal(DEMO_PLAYER_CARD_STATS_KEY));
      playerCardStatsListeners.add(cb);
      return () => playerCardStatsListeners.delete(cb);
    },
    async setStatus(eventId, slug, name, status) {
      const data = readLocal(DEMO_SIGNUPS_KEY);
      data[eventId] = data[eventId] || {};
      data[eventId][slug] = { status, name, ts: Date.now() };
      writeLocal(DEMO_SIGNUPS_KEY, data);
      notifySignups();
    },
    async setEventAddress(eventId, address) {
      const data = readLocal(DEMO_EVENTS_KEY);
      data[eventId] = { ...(data[eventId] || {}), address };
      writeLocal(DEMO_EVENTS_KEY, data);
      notifyEvents();
    },
    // Jednorazowy przydział 90 punktów na karcie zawodnika. Zapisuje się tylko
    // raz — jeśli w bazie już jest wpis dla tego slug, kolejne wywołanie jest
    // ignorowane (blokada po stronie store'a, niezależnie od UI).
    async setPlayerCardStats(slug, stats) {
      const data = readLocal(DEMO_PLAYER_CARD_STATS_KEY);
      if (data[slug]) return; // już zablokowane
      data[slug] = { stats, ts: Date.now() };
      writeLocal(DEMO_PLAYER_CARD_STATS_KEY, data);
      notifyPlayerCardStats();
    },
    subscribeTacticSlots(cb) {
      const data = readLocal(DEMO_TACTIC_KEY);
      cb(readTactic(data));
      tacticListeners.add(cb);
      return () => tacticListeners.delete(cb);
    },
    // Wspólna plansza: patch to dowolne z { slots, formation, positions }.
    // slots i positions są dopisywane po kluczach, tak jak merge w Firestore;
    // flaga "published" (patrz setTacticPublished) zostaje nietknięta.
    async saveTactic(patch) {
      const data = readLocal(DEMO_TACTIC_KEY);
      const next = { ...data, ...patch, ts: Date.now() };
      if (patch.slots) next.slots = { ...data.slots, ...patch.slots };
      if (patch.positions) next.positions = { ...data.positions, ...patch.positions };
      writeLocal(DEMO_TACTIC_KEY, next);
      notifyTactic();
    },
    // Widoczność planszy dla zwykłych użytkowników — dopóki trener/kierownik/
    // Krzysztof Obremski tego nie włączą, oni widzą pustą planszę (patrz
    // visibleTacticSlots() w app.js), niezależnie od tego, co jest w "slots".
    async setTacticPublished(published) {
      const data = readLocal(DEMO_TACTIC_KEY);
      writeLocal(DEMO_TACTIC_KEY, { ...data, published, ts: Date.now() });
      notifyTactic();
    },
    // Wiadomości od trenera/kierownika do wszystkich — lista rośnie tylko
    // przez dopisywanie (nikt nic nie kasuje ani nie edytuje), więc kolejność
    // wg clientTs = kolejność wg indeksu w tablicy.
    subscribeMessages(cb) {
      const data = readLocal(DEMO_MESSAGES_KEY);
      cb(Array.isArray(data.list) ? data.list : []);
      messageListeners.add(cb);
      return () => messageListeners.delete(cb);
    },
    async sendMessage(author, text) {
      const data = readLocal(DEMO_MESSAGES_KEY);
      const list = Array.isArray(data.list) ? data.list : [];
      list.push({
        id: `m${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        author,
        text,
        clientTs: Date.now(),
      });
      writeLocal(DEMO_MESSAGES_KEY, { list });
      notifyMessages();
    },
    subscribeVisitCounts(cb) {
      cb(readLocal(DEMO_VISITS_KEY));
      visitListeners.add(cb);
      return () => visitListeners.delete(cb);
    },
    // Zlicza jedną wizytę danego gracza — rosnący licznik, nigdy nie resetowany.
    async recordVisit(slug, name) {
      const data = readLocal(DEMO_VISITS_KEY);
      const prevCount = data[slug]?.count || 0;
      data[slug] = { name, count: prevCount + 1, lastVisit: Date.now() };
      writeLocal(DEMO_VISITS_KEY, data);
      notifyVisits();
    },
    subscribeGabryssimStats(cb) {
      const data = readLocal(DEMO_GABRYSSIM_KEY);
      cb({ attempts: data.attempts || 0, goals: data.goals || 0 });
      gabryssimListeners.add(cb);
      return () => gabryssimListeners.delete(cb);
    },
    // Zlicza jeden strzał w "Symulatorze Gabrysia" — rosnące liczniki, nigdy
    // nie resetowane (patrz recordGabryssimShot w js/gabryssim.js).
    async recordGabryssimShot(isGoal) {
      const data = readLocal(DEMO_GABRYSSIM_KEY);
      const attempts = (data.attempts || 0) + 1;
      const goals = (data.goals || 0) + (isGoal ? 1 : 0);
      writeLocal(DEMO_GABRYSSIM_KEY, { attempts, goals });
      notifyGabryssim();
    },
    // Transport (podwózki) na dane wydarzenie. Struktura w bazie:
    //   transports/{eventId} -> { offers: { [offerId]: {
    //     driverKey, driverName, time, place, seats,
    //     passengers: { [key]: name } } } }
    // Kierowca (driverKey) siedzi za kierownicą; passengers to chętni na wolne
    // miejsca. Klucz (driverKey/pasażera) to slug gracza albo "staff:<rola>".
    subscribeTransports(cb) {
      cb(readLocal(DEMO_TRANSPORTS_KEY));
      transportListeners.add(cb);
      return () => transportListeners.delete(cb);
    },
    async addTransport(eventId, offerId, offer) {
      const data = readLocal(DEMO_TRANSPORTS_KEY);
      data[eventId] = data[eventId] || {};
      data[eventId][offerId] = {
        ...offer,
        passengers: offer.passengers || {},
        chat: offer.chat || [],
        ts: Date.now(),
      };
      writeLocal(DEMO_TRANSPORTS_KEY, data);
      notifyTransports();
    },
    // Czat wewnątrz jednej oferty transportu — pisać mogą kierowca i pasażerowie
    // (pilnuje tego UI). Wiadomości dopisywane do tablicy chat[] w ofercie.
    async postTransportMessage(eventId, offerId, msg) {
      const data = readLocal(DEMO_TRANSPORTS_KEY);
      if (!data[eventId] || !data[eventId][offerId]) return;
      data[eventId][offerId].chat = data[eventId][offerId].chat || [];
      data[eventId][offerId].chat.push(msg);
      writeLocal(DEMO_TRANSPORTS_KEY, data);
      notifyTransports();
    },
    async joinTransport(eventId, offerId, key, name) {
      const data = readLocal(DEMO_TRANSPORTS_KEY);
      if (!data[eventId] || !data[eventId][offerId]) return;
      data[eventId][offerId].passengers = data[eventId][offerId].passengers || {};
      data[eventId][offerId].passengers[key] = name;
      writeLocal(DEMO_TRANSPORTS_KEY, data);
      notifyTransports();
    },
    async leaveTransport(eventId, offerId, key) {
      const data = readLocal(DEMO_TRANSPORTS_KEY);
      if (!data[eventId] || !data[eventId][offerId] || !data[eventId][offerId].passengers) return;
      delete data[eventId][offerId].passengers[key];
      writeLocal(DEMO_TRANSPORTS_KEY, data);
      notifyTransports();
    },
    async removeTransport(eventId, offerId) {
      const data = readLocal(DEMO_TRANSPORTS_KEY);
      if (!data[eventId]) return;
      delete data[eventId][offerId];
      writeLocal(DEMO_TRANSPORTS_KEY, data);
      notifyTransports();
    },
    // Edycja własnej oferty (kierowca) — nadpisuje tylko podane pola (np.
    // time/place/seats), pasażerowie i czat zostają nietknięci.
    async updateTransport(eventId, offerId, fields) {
      const data = readLocal(DEMO_TRANSPORTS_KEY);
      if (!data[eventId] || !data[eventId][offerId]) return;
      data[eventId][offerId] = { ...data[eventId][offerId], ...fields };
      writeLocal(DEMO_TRANSPORTS_KEY, data);
      notifyTransports();
    },
    // Zmiany danych zawodników ("Zmień dane"): { [slug]: zmienione pola }.
    subscribePeople(cb) {
      cb(readLocal(DEMO_PEOPLE_KEY));
      peopleListeners.add(cb);
      return () => peopleListeners.delete(cb);
    },
    async savePeople(patch) {
      const data = readLocal(DEMO_PEOPLE_KEY);
      for (const [slug, fields] of Object.entries(patch)) data[slug] = { ...data[slug], ...fields };
      writeLocal(DEMO_PEOPLE_KEY, data);
      notifyPeople();
    },
    // Powiadomienia push wymagają prawdziwego Firebase (wysyłka idzie przez
    // Firebase Console — patrz README) — w trybie demo nie ma czego włączać.
    async getMessagingToken() {
      return null;
    },
    async savePushToken() {
      /* no-op w trybie demo */
    },
  };
}

// ---- Tryb Firebase (Firestore) ---------------------------------------------
async function createFirebaseStore() {
  const { initializeApp } = await import(
    "https://www.gstatic.com/firebasejs/10.13.0/firebase-app.js"
  );
  const {
    getFirestore,
    collection,
    doc,
    getDoc,
    onSnapshot,
    setDoc,
    updateDoc,
    deleteField,
    arrayUnion,
    addDoc,
    query,
    orderBy,
    serverTimestamp,
    increment,
    writeBatch,
  } = await import(
    "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js"
  );

  const app = initializeApp(FIREBASE_CONFIG);
  const db = getFirestore(app);

  return {
    mode: "firebase",
    subscribeSignups(cb) {
      return onSnapshot(collection(db, "signups"), (snap) => {
        const data = {};
        snap.forEach((d) => (data[d.id] = d.data().players || {}));
        cb(data);
      });
    },
    subscribeEventMeta(cb) {
      return onSnapshot(collection(db, "events"), (snap) => {
        const data = {};
        snap.forEach((d) => (data[d.id] = d.data()));
        cb(data);
      });
    },
    subscribePlayerCardStats(cb) {
      return onSnapshot(collection(db, "playerCardStats"), (snap) => {
        const data = {};
        snap.forEach((d) => (data[d.id] = d.data()));
        cb(data);
      });
    },
    subscribeTacticSlots(cb) {
      return onSnapshot(doc(db, "tactic", "current"), (snap) => {
        const d = snap.exists() ? snap.data() : {};
        cb(readTactic(d));
      });
    },
    async setStatus(eventId, slug, name, status) {
      await setDoc(
        doc(db, "signups", eventId),
        { players: { [slug]: { status, name, ts: serverTimestamp() } } },
        { merge: true }
      );
    },
    // Jednorazowy przydział 90 punktów na karcie zawodnika — blokada po
    // stronie store'a: jeśli dokument już istnieje, nic nie nadpisuje (nawet
    // gdyby ktoś ominął blokadę w UI).
    async setPlayerCardStats(slug, stats) {
      const ref = doc(db, "playerCardStats", slug);
      const existing = await getDoc(ref);
      if (existing.exists()) return;
      await setDoc(ref, { stats, updatedAt: serverTimestamp() });
    },
    async setEventAddress(eventId, address) {
      await setDoc(
        doc(db, "events", eventId),
        { address, updatedAt: serverTimestamp() },
        { merge: true }
      );
    },
    // patch: dowolne z { slots, formation, positions }. merge:true celowo —
    // nadpisuje tylko podane pola (w positions: tylko podane kółka), a flaga
    // "published" (patrz setTacticPublished) zostaje bez zmian.
    async saveTactic(patch) {
      await setDoc(doc(db, "tactic", "current"), { ...patch, updatedAt: serverTimestamp() }, { merge: true });
    },
    async setTacticPublished(published) {
      await setDoc(doc(db, "tactic", "current"), { published, updatedAt: serverTimestamp() }, { merge: true });
    },
    // Wiadomości od trenera/kierownika do wszystkich. clientTs (liczba, zegar
    // urządzenia nadawcy) służy do sortowania i wyświetlania godziny od razu —
    // serverTimestamp() dopisuje się dopiero po synchronizacji z serwerem.
    subscribeMessages(cb) {
      const q = query(collection(db, "messages"), orderBy("clientTs", "asc"));
      return onSnapshot(q, (snap) => {
        const list = [];
        snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
        cb(list);
      });
    },
    async sendMessage(author, text) {
      await addDoc(collection(db, "messages"), {
        author,
        text,
        clientTs: Date.now(),
        ts: serverTimestamp(),
      });
    },
    subscribeVisitCounts(cb) {
      return onSnapshot(collection(db, "visits"), (snap) => {
        const data = {};
        snap.forEach((d) => (data[d.id] = d.data()));
        cb(data);
      });
    },
    // Zlicza jedną wizytę danego gracza — increment() jest atomowy po stronie
    // serwera, więc wielu graczy odświeżających stronę naraz nie "zjada"
    // sobie nawzajem zliczeń.
    async recordVisit(slug, name) {
      await setDoc(
        doc(db, "visits", slug),
        { name, count: increment(1), lastVisit: serverTimestamp() },
        { merge: true }
      );
    },
    // Zmiany danych zawodników ("Zmień dane"), dokument = slug gracza. Bez
    // reguł dla kolekcji "people" (firestore.rules) baza odmawia odczytu —
    // wtedy strona działa dalej na danych z kodu.
    subscribePeople(cb) {
      return onSnapshot(
        collection(db, "people"),
        (snap) => {
          const data = {};
          snap.forEach((d) => (data[d.id] = d.data()));
          cb(data);
        },
        (err) => console.warn("Brak dostępu do danych zawodników (firestore.rules?):", err.code)
      );
    },
    // Jeden wspólny zapis dla wszystkich podanych osób (np. zmiana kapitana
    // dotyczy dwóch) — albo wchodzi całość, albo nic.
    async savePeople(patch) {
      const batch = writeBatch(db);
      for (const [slug, fields] of Object.entries(patch)) {
        batch.set(doc(db, "people", slug), { ...fields, updatedAt: serverTimestamp() }, { merge: true });
      }
      await batch.commit();
    },
    // Statystyki "Symulatora Gabrysia" — jeden wspólny dokument, liczniki
    // rosną atomowo (increment()), tak jak wizyty powyżej.
    subscribeGabryssimStats(cb) {
      return onSnapshot(doc(db, "gabryssim", "stats"), (snap) => {
        const d = snap.exists() ? snap.data() : {};
        cb({ attempts: d.attempts || 0, goals: d.goals || 0 });
      });
    },
    async recordGabryssimShot(isGoal) {
      await setDoc(
        doc(db, "gabryssim", "stats"),
        { attempts: increment(1), goals: increment(isGoal ? 1 : 0), lastShot: serverTimestamp() },
        { merge: true }
      );
    },
    // Rejestruje TO urządzenie do odbierania powiadomień push — zwraca token
    // FCM (albo null, jeśli przeglądarka odmówiła/nie wspiera). Samo
    // wysyłanie push jest RĘCZNE, z poziomu Firebase Console (patrz README),
    // więc ten token zapisujemy tylko do wglądu/debugowania (savePushToken
    // niżej) — Firebase Console sam wie, do jakich urządzeń wysyłać "wszystkim".
    async getMessagingToken(vapidKey, swRegistration) {
      const { getMessaging, getToken } = await import(
        "https://www.gstatic.com/firebasejs/10.13.0/firebase-messaging.js"
      );
      const messaging = getMessaging(app);
      return getToken(messaging, { vapidKey, serviceWorkerRegistration: swRegistration });
    },
    async savePushToken(token, info) {
      await setDoc(doc(db, "pushTokens", token), { ...info, updatedAt: serverTimestamp() }, { merge: true });
    },
    // Transport (podwózki) na dane wydarzenie — jeden dokument na wydarzenie
    // (transports/{eventId}) z mapą ofert. Zapisy przez merge:true, żeby
    // równoległe edycje różnych ofert/pasażerów nie kasowały się nawzajem;
    // usuwanie (wypisanie pasażera / skasowanie oferty) przez deleteField().
    subscribeTransports(cb) {
      return onSnapshot(collection(db, "transports"), (snap) => {
        const data = {};
        snap.forEach((d) => (data[d.id] = d.data().offers || {}));
        cb(data);
      });
    },
    async addTransport(eventId, offerId, offer) {
      await setDoc(
        doc(db, "transports", eventId),
        {
          offers: {
            [offerId]: {
              ...offer,
              passengers: offer.passengers || {},
              chat: offer.chat || [],
              ts: serverTimestamp(),
            },
          },
        },
        { merge: true }
      );
    },
    // Czat w ofercie — arrayUnion dopina wiadomość atomowo (bez kasowania
    // cudzych). serverTimestamp() nie działa w elemencie tablicy, więc czas
    // bierzemy z zegara nadawcy (msg.ts, liczba) — tak jak clientTs w messages.
    async postTransportMessage(eventId, offerId, msg) {
      await updateDoc(doc(db, "transports", eventId), {
        [`offers.${offerId}.chat`]: arrayUnion(msg),
      });
    },
    async joinTransport(eventId, offerId, key, name) {
      await setDoc(
        doc(db, "transports", eventId),
        { offers: { [offerId]: { passengers: { [key]: name } } } },
        { merge: true }
      );
    },
    async leaveTransport(eventId, offerId, key) {
      await updateDoc(doc(db, "transports", eventId), {
        [`offers.${offerId}.passengers.${key}`]: deleteField(),
      });
    },
    async removeTransport(eventId, offerId) {
      await updateDoc(doc(db, "transports", eventId), {
        [`offers.${offerId}`]: deleteField(),
      });
    },
    // Edycja własnej oferty (kierowca) — merge nadpisuje tylko podane pola
    // (time/place/seats), nie ruszając passengers ani chat.
    async updateTransport(eventId, offerId, fields) {
      await setDoc(
        doc(db, "transports", eventId),
        { offers: { [offerId]: fields } },
        { merge: true }
      );
    },
  };
}

let storePromise = null;
export function getStore() {
  if (!storePromise) {
    storePromise = isFirebaseConfigured()
      ? createFirebaseStore().catch((err) => {
          console.error("Firebase init failed, falling back to demo store:", err);
          return createLocalStore();
        })
      : Promise.resolve(createLocalStore());
  }
  return storePromise;
}
