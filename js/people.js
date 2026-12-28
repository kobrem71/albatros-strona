// "Zmień dane": sprawdzanie danych zawodników z bazy i formularz edycji.
// Kto może to otworzyć i co się dzieje po zapisie — patrz openPersonEditor()
// i applyPeople() w app.js.

export const PERMS = {
  tactics: "Taktyka (ustawienie, skład, publikacja)",
  messages: "Wiadomości do wszystkich",
};
const POSITIONS = ["Bramkarz", "Obrońca", "Wahadłowy", "Pomocnik", "Napastnik"];
const PHOTO_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const PHOTO_SIZE = 400; // px, dłuższy bok
const PHOTO_MAX_CHARS = 700000; // tyle samo pilnuje firestore.rules

// Do bazy może zapisać każdy (brak logowania), więc bierzemy z niej tylko
// znane pola we właściwym kształcie, a zdjęcie tylko jako obraz wpisany w dane.
export function cleanPeople(raw, slugs) {
  const out = {};
  for (const slug of slugs) {
    const d = raw && raw[slug];
    if (!d || typeof d !== "object") continue;
    const p = {};
    if (typeof d.name === "string" && d.name.trim()) p.name = d.name.trim().slice(0, 60);
    if (typeof d.nick === "string") p.nick = d.nick.trim().slice(0, 20);
    if (typeof d.position === "string") p.position = d.position.trim().slice(0, 40);
    if (d.number === null || (Number.isInteger(d.number) && d.number > 0 && d.number < 100)) p.number = d.number;
    for (const k of ["gk", "captain", "rare"]) if (typeof d[k] === "boolean") p[k] = d[k];
    if (Array.isArray(d.perms)) p.perms = Object.keys(PERMS).filter((k) => d.perms.includes(k));
    if (typeof d.photo === "string" && (d.photo === "" || PHOTO_RE.test(d.photo))) p.photo = d.photo;
    out[slug] = p;
  }
  return out;
}

async function shrinkPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, PHOTO_SIZE / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.width * k));
    canvas.height = Math.max(1, Math.round(img.height * k));
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    // WebP zachowuje przezroczyste tło. Safari go nie zapisuje i zwraca PNG —
    // gdyby wyszedł za duży, schodzimy na JPEG z ciemnym tłem.
    let data = canvas.toDataURL("image/webp", 0.85);
    if (data.length > PHOTO_MAX_CHARS) {
      ctx.globalCompositeOperation = "destination-over";
      ctx.fillStyle = "#1c2a52";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      data = canvas.toDataURL("image/jpeg", 0.85);
    }
    return data;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

// values: komplet danych (name, nick, number, ...). onSave dostaje komplet po
// zmianach; gdy rzuci błąd, okno zostaje otwarte z komunikatem.
export function buildPersonForm({ title, values, photoNode, permsLocked, onSave, onCancel }) {
  const field = (label, input, half) =>
    el("label", { className: "person-field" + (half ? " half" : "") }, label, input);
  const text = (value, maxLength) => el("input", { type: "text", value, maxLength, autocomplete: "off" });
  const check = (label, checked) => {
    const input = el("input", { type: "checkbox", checked });
    return { input, row: el("label", { className: "person-check" }, input, label) };
  };

  const name = text(values.name, 60);
  name.required = true;
  const nick = text(values.nick, 20);
  const number = el("input", { type: "number", min: "1", max: "99", step: "1", value: values.number ?? "" });
  const position = text(values.position, 40);
  position.setAttribute("list", "person-positions");
  const positions = el("datalist", { id: "person-positions" }, ...POSITIONS.map((value) => el("option", { value })));
  const gk = check("Chodzi na treningi bramkarskie", values.gk);
  const captain = check("Kapitan", values.captain);
  const rare = check("Gra rzadko (zwinięty pod „Pokaż więcej”)", values.rare);

  // Zdjęcie
  let photo = values.photo;
  const thumb = el("div", { className: "person-photo-thumb" });
  const file = el("input", { type: "file", accept: "image/png,image/jpeg,image/webp" });
  const reset = el("button", { type: "button", className: "link-btn", textContent: "Przywróć zdjęcie ze strony" });
  const drawPhoto = () => {
    thumb.replaceChildren(photoNode(photo));
    reset.hidden = !photo;
  };
  drawPhoto();
  reset.onclick = () => {
    photo = "";
    file.value = "";
    drawPhoto();
  };
  file.onchange = async () => {
    if (!file.files[0]) return;
    showError("");
    save.disabled = true;
    try {
      photo = await shrinkPhoto(file.files[0]);
      drawPhoto();
    } catch {
      showError("Nie da się odczytać tego zdjęcia. Wybierz plik JPG, PNG albo WebP.");
    } finally {
      save.disabled = false;
    }
  };

  // Uprawnienia
  const perms = Object.entries(PERMS).map(([key, label]) => ({ key, ...check(label, values.perms.includes(key)) }));
  const permBox = el("fieldset", {}, el("legend", { textContent: "Uprawnienia" }));
  if (permsLocked) {
    permBox.append(el("p", { className: "person-note", textContent: "Ta osoba ma zawsze wszystkie uprawnienia." }));
  } else {
    permBox.append(
      ...perms.map((p) => p.row),
      el("p", {
        className: "person-note",
        textContent: "Decydują, kto widzi przyciski w aplikacji. Zawodnika wybiera się z listy bez hasła, więc to nie jest zabezpieczenie.",
      })
    );
  }

  const error = el("p", { className: "person-error", hidden: true });
  error.setAttribute("role", "alert");
  const showError = (msg) => {
    error.textContent = msg;
    error.hidden = !msg;
  };
  const cancel = el("button", { type: "button", textContent: "Anuluj", onclick: onCancel });
  const save = el("button", { type: "submit", textContent: "Zapisz" });

  const form = el(
    "form",
    { className: "person-form" },
    el("h2", { textContent: title }),
    field("Imię i nazwisko", name),
    field("Ksywka na karcie i taktyce (puste: z nazwiska)", nick),
    el("div", { className: "person-photo" }, thumb, el("label", { className: "person-photo-btn" }, "Wybierz zdjęcie", file), reset),
    field("Numer", number, true),
    field("Pozycja", position, true),
    positions,
    gk.row,
    captain.row,
    rare.row,
    permBox,
    error,
    el("footer", {}, cancel, save)
  );

  form.onsubmit = async (e) => {
    e.preventDefault();
    if (!name.value.trim()) return showError("Wpisz imię i nazwisko.");
    showError("");
    save.disabled = true;
    save.textContent = "Zapisywanie…";
    try {
      await onSave({
        name: name.value.trim(),
        nick: nick.value.trim().toUpperCase(),
        number: number.value === "" ? null : Number(number.value),
        position: position.value.trim(),
        photo,
        gk: gk.input.checked,
        captain: captain.input.checked,
        rare: rare.input.checked,
        perms: permsLocked ? values.perms : perms.filter((p) => p.input.checked).map((p) => p.key),
      });
    } catch (err) {
      console.error("Nie udało się zapisać danych zawodnika:", err);
      showError(
        err && err.code === "permission-denied"
          ? "Baza odrzuciła zapis. Trzeba opublikować nowe reguły z pliku firestore.rules w Firebase Console."
          : "Nie udało się zapisać. Sprawdź połączenie i spróbuj ponownie."
      );
    } finally {
      save.disabled = false;
      save.textContent = "Zapisz";
    }
  };
  return form;
}
