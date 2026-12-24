// The Load calcs list on the home page: search, filters and sorting. Adapted from the takeoff app's Takeoffs list
// (leeatvision/takeoffs js/takeofflist.js), with the same look and behaviour. Every calc's record is loaded once behind
// sign-in and narrowed here, so typing answers at once.
import { icon } from "./icons.js?v=%%VERSION%%";

const PAGE = 50;            // rows shown before "Show more"

const METHODS = [["optional", "Optional"], ["standard", "Standard"], ["existing", "Existing"]];
const DATES = [["", "Any date"], ["7", "Last 7 days"], ["30", "Last 30 days"], ["90", "Last 90 days"], ["year", "This year"]];
const SIZES = [["", "Any size"], ["0-100", "100 A or less"], ["101-150", "110 to 150 A"], ["151-200", "175 to 200 A"], ["201-", "Over 200 A"]];
const RESULTS = [["", "Final or provisional"], ["final", "Final results"], ["prov", "Provisional results"]];
const LISTED = [["", "On the list"], ["removed", "Taken off the list"], ["all", "Both"]];
const SORTS = [["newest", "Last saved first"], ["oldest", "Oldest first"], ["builder", "Builder, A to Z"], ["job", "Job, A to Z"],
  ["name", "Calc name, A to Z"], ["size", "Largest service first"]];
const BLANK = { text: "", method: [], builder: "", job: "", date: "", size: "", result: "", by: "", listed: "" };
const MORE = ["date", "size", "result", "by", "listed"];   // the ones behind "More filters"

// Kept while the page stays open, so Back from a calc returns to the same narrowed list.
let picked = { ...BLANK }, sort = "newest", moreOpen = false;

const day = (d) => d.toLocaleDateString([], { dateStyle: "medium" });
const byName = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
const plain = (s) => String(s || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const who = (email) => String(email || "").split("@")[0];

/** One record per calc, on the list and taken off it, newest save first. */
export async function loadCalcs(sb) {
  const [on, off] = await Promise.all([sb.rpc("loadcalc_list", { p_removed: false }), sb.rpc("loadcalc_list", { p_removed: true })]);
  if (on.error) throw on.error;
  if (off.error) console.warn("Load calcs taken off the list", off.error);
  return [...on.data, ...(off.data || [])].map((c) => {
    const s = c.summary || {};
    const t = {
      id: c.id, name: c.name, builder: c.builder || "", job: c.job || "", jobId: c.drive_job_id, jobActive: c.job_active,
      at: new Date(c.saved_at || c.created_at), by: c.saved_by || c.created_by || "", saves: c.versions || 0,
      removed: !!c.removed, method: s.method || "", service: Number(s.service) || null, amps: s.amps ?? null,
      provisional: !!s.provisional, address: s.address || "", customer: s.customer || "",
    };
    t.words = plain([t.name, t.builder, t.job, t.address, t.customer, t.by].join(" "));
    return t;
  });
}

function sinceDate(period) {
  const d = new Date(); d.setHours(0, 0, 0, 0);
  if (period === "year") return new Date(d.getFullYear(), 0, 1);
  d.setDate(d.getDate() - Number(period) + 1);
  return d;
}

/** The calcs that fit the search and filters `f`. */
export function narrow(all, f) {
  const words = plain(f.text).split(/\s+/).filter(Boolean);
  const since = f.date ? sinceDate(f.date) : null;
  const [low, high] = f.size ? f.size.split("-").map((v) => (v === "" ? Infinity : Number(v))) : [];
  return all.filter((t) => words.every((w) => t.words.includes(w))
    && (!f.method.length || f.method.includes(t.method))
    && (!f.builder || t.builder === f.builder)
    && (!f.job || t.jobId === f.job)
    && (!since || t.at >= since)
    && (!f.size || (t.service != null && t.service >= low && t.service <= high))
    && (!f.result || t.provisional === (f.result === "prov"))
    && (!f.by || t.by === f.by)
    && (f.listed === "all" || t.removed === (f.listed === "removed")));
}

export function sorted(rows, how) {
  const newest = (a, b) => b.at - a.at;
  const order = {
    newest, oldest: (a, b) => a.at - b.at,
    builder: (a, b) => byName(a.builder, b.builder) || byName(a.job, b.job) || newest(a, b),
    job: (a, b) => byName(a.job, b.job) || newest(a, b), name: (a, b) => byName(a.name, b.name) || newest(a, b),
    size: (a, b) => (b.service ?? -1) - (a.service ?? -1) || newest(a, b),
  };
  return [...rows].sort(order[how] || newest);
}

/** The whole "All load calcs" card. */
export function calcList({ h }, all) {
  let shown = PAGE;
  const listedCount = all.filter((t) => !t.removed).length;
  const badge = h("span", { class: "count-badge" }, String(listedCount));
  const card = h("div", { class: "card card-flush" },
    h("div", { class: "card-head pad" }, h("h2", {}, icon("calc", 16), "All load calcs"), badge));
  if (!all.length) { card.append(h("p", { class: "muted pad" }, "No load calcs yet. Start one with New load calc.")); return card; }

  // choices that no longer exist (a builder or job renamed since) would hide everything without saying why
  if (picked.builder && !all.some((t) => t.builder === picked.builder)) picked.builder = "";
  if (picked.job && !all.some((t) => t.jobId === picked.job)) picked.job = "";
  if (picked.by && !all.some((t) => t.by === picked.by)) picked.by = "";

  const set = (change) => { picked = { ...picked, ...change }; shown = PAGE; paint(); };
  const fill = (sel, options, value) => {
    sel.replaceChildren(...options.map(([v, t]) => h("option", { value: v }, t)));
    sel.value = value;
    sel.classList.toggle("on", !!value);
  };
  const field = (label, key) => {
    const sel = h("select", { onchange: () => set({ [key]: sel.value }) });
    return { sel, el: h("label", { class: "tl-field" }, label, sel) };
  };

  const text = h("input", { type: "search", placeholder: "Search calc, builder, job or address", "aria-label": "Search load calcs",
    autocomplete: "off", enterkeyhint: "search", oninput: () => set({ text: text.value }) });
  text.value = picked.text;
  const chips = METHODS.map(([key, label]) => {
    const n = h("b", {});
    const el = h("button", { type: "button", class: "tag-chip", onclick: () =>
      set({ method: picked.method.includes(key) ? picked.method.filter((k) => k !== key) : [...picked.method, key] }) }, label, n);
    return { key, el, n };
  });
  const builder = field("Builder", "builder"), job = field("Job", "job");
  builder.sel.addEventListener("change", () => {   // a job belongs to one builder
    if (picked.job && !all.some((t) => t.jobId === picked.job && t.builder === picked.builder)) set({ job: "" });
  });
  const more = { date: field("Saved", "date"), size: field("Service size", "size"), result: field("Result", "result"),
    by: field("Saved by", "by"), listed: field("List", "listed") };
  const people = [...new Set(all.map((t) => t.by).filter(Boolean))].sort(byName);
  more.by.el.hidden = people.length < 2 && !picked.by;
  more.listed.el.hidden = !all.some((t) => t.removed);
  const moreBox = h("div", { class: "tl-fields", id: "tl-more" }, MORE.map((k) => more[k].el));
  const moreBtn = h("button", { type: "button", class: "btn-sm", "aria-controls": "tl-more",
    onclick: () => { moreOpen = !moreOpen; paint(); } });
  const clear = h("button", { type: "button", class: "btn-sm", onclick: () => { text.value = ""; set({ ...BLANK }); } },
    icon("x", 14), "Clear all");
  const sortSel = h("select", { "aria-label": "Sort", onchange: () => { sort = sortSel.value; shown = PAGE; paint(); } },
    SORTS.map(([v, t]) => h("option", { value: v }, t)));
  sortSel.value = sort;
  const found = h("span", { class: "tl-found", role: "status" });
  const rows = h("ul", { class: "job-list" });
  const foot = h("div", { class: "tl-foot" });

  function row(t) {
    const method = METHODS.find(([k]) => k === t.method)?.[1];
    const facts = [t.builder || "No builder", t.job + (t.jobActive === false ? " (no longer in Drive)" : ""),
      t.address && t.address !== t.job && t.address, method && `${method} method`, day(t.at), who(t.by),
      t.saves > 1 && `${t.saves} saves`, t.removed && "taken off the list"].filter(Boolean);
    const pill = t.provisional ? h("span", { class: "pill warn" }, "provisional")
      : t.service ? h("span", { class: "pill svc" }, `${t.service} A`) : h("span", { class: "pill" }, "no result");
    return h("li", {}, h("a", { href: `index.html#calc=${t.id}` },
      h("span", { class: "job-icon" }, icon("calc", 20)),
      h("span", { class: "job-main" }, h("span", { class: "job-name" }, t.name), h("span", { class: "job-meta" }, facts.join(" · "))),
      pill, icon("next", 18)));
  }

  function paint() {
    const f = picked;
    fill(builder.sel, [["", "All builders"], ...[...new Set(all.map((t) => t.builder).filter(Boolean))].sort(byName).map((b) => [b, b])], f.builder);
    const jobs = new Map(all.filter((t) => t.jobId && (!f.builder || t.builder === f.builder)).map((t) => [t.jobId, t.job || "Unnamed job"]));
    fill(job.sel, [["", "All jobs"], ...[...jobs].sort((a, b) => byName(a[1], b[1]))], f.job);
    fill(more.date.sel, DATES, f.date); fill(more.size.sel, SIZES, f.size); fill(more.result.sel, RESULTS, f.result);
    fill(more.by.sel, [["", "Anyone"], ...people.map((p) => [p, p])], f.by); fill(more.listed.sel, LISTED, f.listed);

    // each method shows how many calcs it holds under the other filters
    const others = narrow(all, { ...f, method: [] });
    for (const c of chips) {
      const on = f.method.includes(c.key);
      c.el.classList.toggle("on", on); c.el.setAttribute("aria-pressed", String(on));
      c.n.textContent = others.filter((t) => t.method === c.key).length;
    }
    const hiddenOn = MORE.filter((k) => f[k]).length;
    moreBox.hidden = !moreOpen;
    moreBtn.setAttribute("aria-expanded", String(moreOpen));
    moreBtn.replaceChildren(moreOpen ? "Fewer filters" : `More filters${hiddenOn ? ` (${hiddenOn} on)` : ""}`);
    const narrowed = !!f.text.trim() || f.method.length > 0 || !!f.builder || !!f.job || hiddenOn > 0;
    clear.hidden = !narrowed;

    const hits = sorted(narrow(all, f), sort);
    found.textContent = narrowed ? `${hits.length} of ${listedCount} load calcs` : `${listedCount} load calc${listedCount === 1 ? "" : "s"}`;
    rows.replaceChildren(...hits.slice(0, shown).map(row));
    foot.replaceChildren(...(!hits.length ? [h("p", { class: "muted" }, "No load calcs match. Try fewer words, or clear the filters.")]
      : hits.length > shown ? [h("button", { type: "button", onclick: () => { shown += PAGE; paint(); } }, `Show ${Math.min(PAGE, hits.length - shown)} more`)] : []));
    foot.hidden = !foot.childElementCount;
  }
  paint();
  card.append(h("div", { class: "tl-tools" },
      h("div", { class: "tl-search" }, icon("search", 18), text),
      h("div", { class: "tl-chips", role: "group", "aria-label": "Method" }, chips.map((c) => c.el)),
      h("div", { class: "tl-fields" }, builder.el, job.el), moreBox,
      h("div", { class: "tl-line" }, found, clear, moreBtn, sortSel)),
    rows, foot);
  return card;
}
