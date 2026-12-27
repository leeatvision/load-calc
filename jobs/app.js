// The Load calcs page: sign in, then every saved load calculation by builder and job, and a card to start a new one.
// Built like the takeoff app's home page (leeatvision/takeoffs js/app.js) so the two look and work the same.
// The page holds no data and no secret: calcs are in Supabase behind sign-in, row security and the load calc's own
// list of people (loadcalc_allowed_emails). The calculator itself is index.html; a calc opens there as #calc=<id>.
import { icon } from "./icons.js?v=%%VERSION%%";
import { loadCalcs, calcList } from "./list.js?v=%%VERSION%%";
import { jobPicker } from "./jobpicker.js?v=%%VERSION%%";

const meta = (n) => document.querySelector(`meta[name="${n}"]`)?.content || "";
const SUPABASE_URL = meta("supabase-url"), SUPABASE_KEY = meta("supabase-key"), COMPANY_SHORT = meta("company-short");
const NEXT = "loadcalc-next";   // where to go after signing in (the calculator sends people here to sign in)
const main = document.getElementById("main");

// ---------- small helpers (as in the takeoff app) ----------
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : String(kid));
  return el;
};
function toast(msg, ms = 3500) {
  const t = document.getElementById("toast");
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), ms);
}
function fail(where, error) {
  console.error(where, error);
  main.replaceChildren(h("div", { class: "card" }, h("h1", {}, where), h("div", { class: "error" }, error?.message || String(error))));
}

// A local preview built without the brand files has no database: say so instead of failing.
if (!/^https:\/\//.test(SUPABASE_URL)) {
  main.replaceChildren(h("div", { class: "card nodb" }, h("h1", {}, "No database set up"),
    h("p", {}, "This copy of the page was built without the company's brand files, so it has no database to sign in to. The calculator still works on its own."),
    h("p", {}, h("a", { class: "button primary", href: "index.html" }, "Open the calculator"))));
  throw new Error("No Supabase address in this build");
}
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

window.addEventListener("hashchange", route);
// Supabase also says SIGNED_IN when a signed-in page opens or comes back to the front (phones): only a real sign-in
// redraws the page.
let showingSignedIn = false;
sb.auth.onAuthStateChange((event) => {
  if ((event === "SIGNED_IN" && !showingSignedIn) || event === "SIGNED_OUT") route();
});
document.getElementById("sign-out").addEventListener("click", async () => { await sb.auth.signOut({ scope: "local" }); location.hash = "#/"; });

async function route() {
  const { data: { session } } = await sb.auth.getSession();
  showingSignedIn = !!session;
  document.getElementById("nav").hidden = !session;
  if (!session) return showSignIn();
  // back to the calc that sent us here to sign in
  const next = sessionStorage.getItem(NEXT);
  if (next) { sessionStorage.removeItem(NEXT); if (/^index\.html(#[\w=&%.+-]*)?$/.test(next)) return location.replace(next); }
  document.getElementById("who").textContent = session.user.email;
  document.querySelectorAll("#nav a[data-route]").forEach((a) => a.classList.toggle("active", a.dataset.route === "calcs"));
  try { await showHome(); } catch (e) { fail("Couldn't load the page", e); }
}

// ---------- sign in ----------
function showSignIn() {
  // The same email and 6-digit PIN as the company's planning and takeoff apps: the planning app's sign-in function
  // (pin-auth) checks the PIN and hands back a session. Nobody has a separate password, and no email is sent. Saved
  // calcs stay visible only to the people on the load calc's list.
  const email = h("input", { type: "email", autocomplete: "username", required: true });
  const pin = h("input", { type: "password", inputmode: "numeric", autocomplete: "current-password", maxlength: "6",
    pattern: "[0-9]{6}", required: true });
  const msg = h("div");
  const go = h("button", { class: "primary", type: "submit" }, "Sign in");
  const form = h("form", { class: "card", style: "max-width:460px;margin:40px auto" },
    h("h1", {}, "Sign in"),
    h("p", { class: "muted small" }, `Use your email and the same 6-digit PIN as ${COMPANY_SHORT ? COMPANY_SHORT + "'s" : "the"} planning app. Only listed people can use the load calc.`),
    h("label", {}, "Email"), email, h("label", {}, "6-digit PIN"), pin,
    h("div", { style: "margin-top:16px" }, go), msg);
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    msg.replaceChildren();
    go.disabled = true;
    try {
      const { data, error } = await sb.functions.invoke("pin-auth",
        { body: { action: "login", email: email.value.trim().toLowerCase(), pin: pin.value.trim() } });
      if (error) {
        let text = error.message;
        try { text = (await error.context.json()).error || text; } catch {}
        throw new Error(text);
      }
      const { error: se } = await sb.auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token });
      if (se) throw se;
    } catch (e) {
      msg.replaceChildren(h("div", { class: "error" }, "Sign-in failed: " + (e.message || e)));
      go.disabled = false;
    }
  });
  main.replaceChildren(form);
}

// ---------- home: the list and a new calc ----------
async function showHome() {
  const allowed = await sb.rpc("loadcalc_is_allowed");
  if (allowed.error || !allowed.data) {
    main.replaceChildren(h("div", { class: "card" }, h("h1", {}, "Not on the list"),
      h("p", {}, "You're signed in, but this account isn't on the load calc's list. Ask Lee to add it.")));
    return;
  }
  const [{ data: builders, error: be }, calcs] = await Promise.all([sb.rpc("loadcalc_builders"), loadCalcs(sb)]);
  if (be) throw be;

  // Builders come from the folder names in the builders folder on Drive, as in the takeoff app.
  const builderSel = h("select", {}, h("option", { value: "" }, "Pick the builder…"), builders.map((b) => h("option", { value: b }, b)));
  const onJob = h("div", { class: "small muted", style: "margin-top:6px" });
  const picker = jobPicker({ sb, h, toast }, { onPick: async (id) => paintOnJob(id) });
  builderSel.addEventListener("change", () => { picker.setBuilder(builderSel.value); paintOnJob(null); });
  function paintOnJob(id) {   // the calcs this job already has, so nobody starts a second one by mistake
    const mine = calcs.filter((c) => id && c.jobId === id && !c.removed);
    onJob.replaceChildren(...(mine.length ? ["Already on this job: ",
      ...mine.flatMap((c, i) => [i ? ", " : "", h("a", { href: `index.html#calc=${c.id}` }, c.name)])] : []));
    onJob.hidden = !mine.length;
  }
  paintOnJob(null);
  const name = h("input", { type: "text", maxlength: "120", placeholder: "e.g. As designed, or With 2nd EV charger" });
  const start = h("select", {},
    h("option", { value: "blank" }, "A blank calculation"),
    h("option", { value: "current" }, "What's in the calculator now"),
    h("option", { value: "example" }, "The NEC example house"));
  // The calculator's "Save to a job…" sends people here to start a calc from its inputs.
  if (new URLSearchParams(location.search).get("start") === "current") start.value = "current";
  const go = h("button", { class: "primary", type: "submit" }, "Create and open");
  const form = h("form", { class: "card" },
    h("div", { class: "card-head" }, h("h2", {}, icon("plus", 16), "New load calc")),
    h("label", {}, "Builder"), builderSel,
    h("div", { class: "small muted", style: "margin-top:4px" }, "Missing a builder? Add a folder for them in the builders folder on Drive; it shows here within 15 minutes."),
    h("label", {}, "Job"), picker.el, onJob,
    h("label", {}, "Name of this calc"), name,
    h("label", {}, "Start from"), start,
    h("div", { style: "margin-top:14px" }, go));
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (!builderSel.value) return toast("Pick the builder first. The app never guesses one.");
    go.disabled = true;
    try {
      const job = await picker.settle();
      if (!job) { go.disabled = false; return toast("Pick the job, or add one."); }
      // The calculator makes the calc and saves its first version, then shows it as #calc=<id>.
      const q = new URLSearchParams({ new: job, name: name.value.trim() || "Load calc", start: start.value,
        builder: builderSel.value, jobname: picker.job()?.name || "" });
      location.href = `index.html#${q}`;
    } catch (e) { toast(e.message || String(e), 6000); go.disabled = false; }
  });

  const list = calcList({ h }, calcs);
  main.replaceChildren(h("div", { class: "page-head" }, h("h1", {}, "Load calcs"),
      h("p", { class: "muted" }, "Every saved load calculation, by builder and job. Open one to change it; each save is kept in its history.")),
    h("div", { class: "home-grid" }, list, h("div", { class: "home-side" }, form)));
}

route();
