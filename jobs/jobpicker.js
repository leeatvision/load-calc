// The Job picker: one of the folders inside the builder's folder on Drive, shared with the takeoff app. Adapted from
// the takeoff app's js/drivejobs.js (leeatvision/takeoffs): the same choices, wording and behaviour, but it goes through
// the load calc's own database functions (loadcalc_jobs, loadcalc_add_job, loadcalc_rename_job), which check the load
// calc's list of people. A job added or renamed here is usable at once; the Drive script makes or renames its folder
// within 5 minutes.

/**
 * `onPick(id)` runs when the choice changes and may refuse by throwing.
 * Renaming is behind its own "Change job name" button and only its Save name button or Enter saves it: it renames the
 * real Drive folder, so nobody should do it without meaning to.
 * Returns { el, setBuilder(name, id), settle(), job() }; settle() finishes a typed new job, drops an unsaved rename,
 * and gives the job's id.
 */
export function jobPicker({ sb, h, toast }, { onPick = async () => {} } = {}) {
  let builder = "", jobs = [], value = null, mode = "", load = 0;
  const sel = h("select", { "aria-label": "Job" });
  const renameBtn = h("button", { type: "button", class: "small job-rename" }, "Change job name");
  const name = h("input", { type: "text", maxlength: "120" });
  const save = h("button", { type: "button", class: "small" });
  const cancel = h("button", { type: "button", class: "small" }, "Cancel");
  const edit = h("div", { class: "job-edit" }, name, save, cancel);
  const note = h("div", { class: "small muted", style: "margin-top:4px" });
  const el = h("div", { class: "job-picker" }, sel, renameBtn, edit, note);

  const current = () => jobs.find((j) => j.id === value) || null;
  function paint() {
    const now = current();
    sel.replaceChildren(h("option", { value: "" }, builder ? "Pick the job…" : "Pick the builder first…"),
      ...jobs.map((j) => h("option", { value: j.id }, j.active ? j.name : `${j.name} (no longer in Drive)`)),
      ...(builder ? [h("option", { value: "__new" }, "Add a job…")] : []));
    sel.value = mode === "add" ? "__new" : value || "";
    sel.disabled = !builder;
    renameBtn.hidden = !now?.active || !!mode;
    edit.hidden = !mode;
    save.textContent = mode === "add" ? "Add job" : "Save name";
    name.placeholder = mode === "add" ? "Job name, e.g. the street address" : "";
    name.setAttribute("aria-label", mode === "add" ? "New job's name" : "Job's new name");
    note.textContent = mode === "add" ? "This also makes a folder with this name in the builder's Drive folder, within 5 minutes."
      : mode === "rename" ? "This also renames the job's folder in Drive, within 5 minutes."
      : now?.drive_error ? `Drive refused the last change to this folder: ${now.drive_error}${now.drive_todo ? " Trying again." : " Use Change job name to try again."}`
      : now?.drive_todo === "create" ? "Its Drive folder will be made within 5 minutes."
      : now?.drive_todo === "rename" ? "Its Drive folder will be renamed within 5 minutes." : "";
    note.hidden = !note.textContent;
  }
  async function pick(id) {
    const before = value;
    value = id || null; mode = ""; paint();
    if (value === before) return;
    try { await onPick(value); } catch (e) { value = before; paint(); throw e; }
  }
  // Saves what's typed; the database refuses blank, hidden (zzz_, aaa_) and repeated names in plain words.
  let saving = null;
  function commit() {
    saving ??= (async () => {
      save.disabled = true;
      try {
        const { data, error } = mode === "add"
          ? await sb.rpc("loadcalc_add_job", { p_builder: builder, p_name: name.value })
          : await sb.rpc("loadcalc_rename_job", { p_id: value, p_name: name.value });
        if (error) throw error;
        jobs = [...jobs.filter((j) => j.id !== data.id), data].sort((a, b) => a.name.localeCompare(b.name));
        await pick(data.id);
      } finally { save.disabled = false; saving = null; }
    })();
    return saving;
  }
  const tell = (e) => toast(e.message || String(e), 6000);
  sel.addEventListener("change", () => {
    if (sel.value === "__new") { mode = "add"; name.value = ""; paint(); name.focus(); } else pick(sel.value).catch(tell);
  });
  renameBtn.addEventListener("click", () => { mode = "rename"; name.value = current().name; paint(); name.focus(); name.select(); });
  save.addEventListener("click", () => commit().catch(tell));
  cancel.addEventListener("click", () => { mode = ""; paint(); });
  name.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); commit().catch(tell); }
    if (e.key === "Escape") { mode = ""; paint(); }
  });
  paint();

  return {
    el,
    job: current,
    async setBuilder(b, id = null) {
      const mine = ++load;
      builder = b || ""; jobs = []; value = id; mode = ""; paint();
      if (!builder) return;
      const { data, error } = await sb.rpc("loadcalc_jobs", { p_builder: builder, p_keep: id });
      if (mine !== load) return;   // another builder was picked meanwhile
      if (error) return tell(error);
      jobs = data; paint();
    },
    async settle() {
      if (saving) await saving;
      else if (mode === "add" && name.value.trim()) await commit();
      mode = ""; paint();   // "Add a job…" with nothing typed, or a rename nobody saved
      return value;
    },
  };
}
