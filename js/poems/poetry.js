// منطق «گنجینه شعر و ادبیات فارسی» — فهرست، جست‌وجو، دسته‌بندی، صفحهٔ مستقل هر شعر
// داده‌ها فقط هنگام ورود کاربر با import پویا بارگذاری می‌شوند (سبک؛ بدون اثر بر حسابداری).
const $ = (s) => document.querySelector(s);

let POEMS = [];
let CATEGORIES = [];
let state = { cat: "all", q: "", page: 1, perPage: 8 };

function faNum(n) { return String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]); }

function catName(id) {
  const c = CATEGORIES.find((x) => x.id === id);
  return c ? c.name : "";
}

function filtered() {
  const q = state.q.trim().toLowerCase();
  return POEMS.filter((p) => {
    if (state.cat !== "all" && p.category !== state.cat) return false;
    if (!q) return true;
    return (p.title + " " + p.poet).toLowerCase().includes(q);
  });
}

function renderChips() {
  const host = $("#poem-cats");
  host.replaceChildren();
  const items = [{ id: "all", name: "همه" }, ...CATEGORIES];
  items.forEach((c) => {
    const count = c.id === "all" ? POEMS.length : POEMS.filter((p) => p.category === c.id).length;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "poem-chip" + (state.cat === c.id ? " active" : "");
    b.innerHTML = `<span>${c.name}</span><small>${faNum(count)}</small>`;
    b.addEventListener("click", () => { state.cat = c.id; state.page = 1; renderChips(); renderList(); });
    host.append(b);
  });
}

function renderList() {
  const host = $("#poem-list");
  const pager = $("#poem-pager");
  const data = filtered();
  const pages = Math.max(1, Math.ceil(data.length / state.perPage));
  state.page = Math.min(state.page, pages);
  const slice = data.slice((state.page - 1) * state.perPage, state.page * state.perPage);
  host.replaceChildren();
  if (!slice.length) {
    const empty = document.createElement("div");
    empty.className = "poem-empty";
    empty.textContent = "شعری با این جست‌وجو یا دسته پیدا نشد.";
    host.append(empty);
  }
  slice.forEach((p) => {
    const card = document.createElement("a");
    card.className = "poem-card";
    card.href = "#p/" + p.id;
    const first = String(p.lines[0] || "").split("|")[0].trim();
    card.innerHTML = `
      <div class="poem-card-head"><strong>${p.title}</strong><span class="poet-badge">${p.poet}</span></div>
      <div class="poem-card-preview">«${first}…»</div>
      <div class="poem-card-meta"><span>${catName(p.category)}</span><span>${faNum(p.lines.length)} بیت</span></div>`;
    host.append(card);
  });
  pager.replaceChildren();
  const prev = document.createElement("button");
  prev.type = "button"; prev.className = "btn btn-outline"; prev.textContent = "→ قبلی";
  prev.disabled = state.page <= 1;
  prev.addEventListener("click", () => { state.page--; renderList(); window.scrollTo({ top: 0, behavior: "smooth" }); });
  const label = document.createElement("span");
  label.className = "poem-page-label";
  label.textContent = `صفحهٔ ${faNum(state.page)} از ${faNum(pages)} — ${faNum(data.length)} شعر`;
  const next = document.createElement("button");
  next.type = "button"; next.className = "btn btn-outline"; next.textContent = "بعدی ←";
  next.disabled = state.page >= pages;
  next.addEventListener("click", () => { state.page++; renderList(); window.scrollTo({ top: 0, behavior: "smooth" }); });
  pager.append(prev, label, next);
}

function renderPoem(id) {
  const poem = POEMS.find((p) => p.id === id);
  const list = $("#poem-library");
  const view = $("#poem-view");
  if (!poem) { location.hash = ""; return; }
  const idx = POEMS.findIndex((p) => p.id === id);
  const prevPoem = POEMS[(idx - 1 + POEMS.length) % POEMS.length];
  const nextPoem = POEMS[(idx + 1) % POEMS.length];
  list.hidden = true;
  view.hidden = false;
  const host = $("#poem-view-body");
  const verses = poem.lines.map((line) => {
    const parts = String(line).split("|").map((s) => s.trim());
    const beyt = document.createElement("div");
    beyt.className = "poem-beyt";
    parts.forEach((hem) => {
      const mesra = document.createElement("span");
      mesra.className = "poem-mesra";
      mesra.textContent = hem;
      beyt.append(mesra);
    });
    return beyt;
  });
  host.replaceChildren();
  const h = document.createElement("h2");
  h.className = "poem-view-title";
  h.textContent = poem.title;
  const meta = document.createElement("div");
  meta.className = "poem-view-meta";
  meta.innerHTML = `<b>${poem.poet}</b><span>${poem.source}</span><span class="poem-cat-pill">${catName(poem.category)}</span>`;
  const body = document.createElement("div");
  body.className = "poem-view-text";
  verses.forEach((v) => body.append(v));
  const nav = document.createElement("div");
  nav.className = "poem-view-nav";
  const back = document.createElement("a");
  back.className = "btn btn-outline"; back.href = "#library"; back.textContent = "→ بازگشت به فهرست شعرها";
  const prevB = document.createElement("a");
  prevB.className = "btn btn-outline"; prevB.href = "#p/" + prevPoem.id; prevB.textContent = "شعر قبلی →";
  const nextB = document.createElement("a");
  nextB.className = "btn btn-teal"; nextB.href = "#p/" + nextPoem.id; nextB.textContent = "شعر بعدی ←";
  nav.append(back, prevB, nextB);
  host.append(h, meta, body, nav);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function route() {
  const hash = location.hash || "";
  const m = hash.match(/^#p\/([\w-]+)$/);
  if (m) { renderPoem(m[1]); return; }
  $("#poem-library").hidden = false;
  $("#poem-view").hidden = true;
  renderList();
}

async function boot() {
  const mod = await import("./poems-data.js");
  POEMS = mod.POEMS;
  CATEGORIES = mod.POEM_CATEGORIES;
  renderChips();
  $("#poem-search").addEventListener("input", (e) => { state.q = e.target.value; state.page = 1; renderList(); });
  window.addEventListener("hashchange", route);
  route();
}

boot().catch((error) => {
  const host = $("#poem-list");
  if (host) {
    const box = document.createElement("div");
    box.className = "poem-empty";
    box.textContent = "بارگذاری شعرها ناموفق بود: " + (error.message || "خطای ناشناخته");
    host.replaceChildren(box);
  }
  console.error("poetry", error);
});
