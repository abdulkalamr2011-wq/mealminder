const $ = (selector) => document.querySelector(selector);
const STORAGE_KEY = "mealminder-data-v1";
const sampleData = {
  records: [
    ["Masala dosa", 142, 132], ["Idli sambar", 128, 119], ["Veg meals", 96, 88],
    ["Lemon rice", 84, 82], ["Paneer wrap", 70, 59]
  ].map(([name, prepared, sold], i) => ({
    id: i + 1, name, prepared, sold,
    date: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)
  })),
  ingredients: [
    { id: 1, name: "Rice", unit: "kg", qty: 18, reorder: 10, expiry: "2027-01-18" },
    { id: 2, name: "Potatoes", unit: "kg", qty: 6, reorder: 8, expiry: "2026-12-09" },
    { id: 3, name: "Cooking oil", unit: "L", qty: 12, reorder: 5, expiry: "2027-02-12" },
    { id: 4, name: "Tomatoes", unit: "kg", qty: 4, reorder: 6, expiry: "2026-12-08" },
    { id: 5, name: "Paneer", unit: "kg", qty: 3, reorder: 4, expiry: "2026-12-10" }
  ]
};
let appData = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null") || sampleData;
let serverAvailable = false;

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function localISO(date = new Date()) { return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
function dateLabel(value) { return new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" }); }
function saveLocal() { localStorage.setItem(STORAGE_KEY, JSON.stringify(appData)); }

function forecast(name) {
  const recent = appData.records.filter((r) => r.name === name).sort((a, b) => a.date.localeCompare(b.date)).slice(-3);
  const weights = [0.2, 0.3, 0.5].slice(3 - recent.length);
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  return totalWeight ? Math.round(recent.reduce((sum, row, i) => sum + row.sold * weights[i], 0) / totalWeight) : 0;
}
function inventoryStatus(item) {
  const days = Math.ceil((new Date(`${item.expiry}T12:00:00`) - new Date(`${localISO()}T12:00:00`)) / 86400000);
  if (days < 0) return { label: "Expired", cls: "expired" };
  if (item.qty <= item.reorder) return { label: "Low stock", cls: "low" };
  if (days <= 7) return { label: "Expiring soon", cls: "soon" };
  return { label: "In stock", cls: "" };
}

function render() {
  const today = localISO();
  $("#today").textContent = new Date().toLocaleDateString(undefined, { weekday: "short", month: "long", day: "numeric" });
  const todayRows = appData.records.filter((r) => r.date === today);
  const prepared = todayRows.reduce((sum, row) => sum + row.prepared, 0);
  const sold = todayRows.reduce((sum, row) => sum + row.sold, 0);
  const surplus = prepared - sold;
  $("#prepared-total").textContent = prepared.toLocaleString();
  $("#sold-total").textContent = sold.toLocaleString();
  $("#surplus-total").textContent = surplus.toLocaleString();
  $("#sold-note").textContent = `${prepared ? Math.round(sold / prepared * 100) : 0}% of today’s preparation`;
  $("#waste-rate").textContent = `${prepared ? Math.round(surplus / prepared * 100) : 0}% surplus rate`;
  const alertCount = appData.ingredients.filter((item) => inventoryStatus(item).cls).length;
  $("#alert-total").textContent = alertCount;
  $("#alert-note").textContent = alertCount ? `${alertCount} item${alertCount === 1 ? "" : "s"} to review` : "All stock looks good";

  const names = [...new Set(appData.records.map((r) => r.name))];
  const forecasts = names.map((name) => ({ name, value: forecast(name) })).sort((a, b) => b.value - a.value);
  const max = Math.max(1, ...forecasts.map((item) => item.value));
  $("#forecast-list").innerHTML = forecasts.slice(0, 5).map((item) => `<div class="forecast-row"><span class="forecast-name">${esc(item.name)}</span><span class="forecast-track"><i style="width:${Math.max(4, item.value / max * 100)}%"></i></span><span class="forecast-value">${item.value}<small>portions</small></span></div>`).join("") || '<p class="panel-sub">Add sales records to see a forecast.</p>';
  $("#inventory-list").innerHTML = appData.ingredients.map((item) => {
    const status = inventoryStatus(item);
    return `<div class="inventory-row"><div><div class="ingredient-name">${esc(item.name)}</div><div class="ingredient-meta">Reorder at ${item.reorder} ${esc(item.unit)} · Expires ${dateLabel(item.expiry)}</div></div><div class="stock-right"><div class="stock-qty">${item.qty} ${esc(item.unit)}</div><span class="badge ${status.cls}">${status.label}</span></div></div>`;
  }).join("") || '<p class="panel-sub">No ingredients added yet.</p>';

  const latestDate = [...new Set(appData.records.map((r) => r.date))].sort().at(-1);
  const latestRows = appData.records.filter((r) => r.date === latestDate);
  $("#waste-list").innerHTML = latestRows.map((row) => `<div class="waste-row"><span class="waste-name">${esc(row.name)}</span><span class="stack-track" aria-label="${row.sold} sold and ${row.prepared - row.sold} surplus"><i class="stack-sold" style="width:${row.prepared ? 100 * row.sold / row.prepared : 0}%"></i></span><span class="waste-amount"><strong>${row.prepared - row.sold}</strong> surplus <span aria-hidden="true">·</span> ${row.sold} sold</span></div>`).join("") || '<p class="panel-sub">Record a day of service to view portions.</p>';
  $("#period-note").textContent = latestDate ? `Service on ${dateLabel(latestDate)}` : "Recent records";
  const history = [...appData.records].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
  $("#history").innerHTML = history.map((row) => `<div class="history-item"><span>${esc(row.name)} <span class="ingredient-meta">· ${dateLabel(row.date)}</span></span><span>${row.sold}/${row.prepared} sold · ${row.prepared - row.sold} surplus</span></div>`).join("");
}

async function load() {
  try {
    const response = await fetch("/api/data", { cache: "no-store" });
    if (!response.ok) throw new Error("Local server unavailable");
    appData = await response.json();
    serverAvailable = true;
  } catch {
    serverAvailable = false;
    appData = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null") || sampleData;
    saveLocal();
  }
  render();
}

function toast(message) {
  const element = $(".toast");
  element.textContent = message;
  element.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => element.classList.remove("show"), 3000);
}
const formValues = (form) => Object.fromEntries(new FormData(form).entries());
function wireForm(formSelector, dialogSelector, endpoint, convert, collection) {
  const form = $(formSelector);
  const dialog = $(dialogSelector);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const error = form.querySelector(".form-error");
    error.textContent = "";
    const item = convert(formValues(form));
    try {
      if (serverAvailable) {
        const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(item) });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Please check your entries.");
        await load();
      } else {
        if (collection === "records" && item.sold > item.prepared) throw new Error("Sold portions cannot exceed portions prepared.");
        item.id = Math.max(0, ...appData[collection].map((row) => row.id || 0)) + 1;
        appData[collection].push(item);
        saveLocal();
        render();
      }
      dialog.close();
      form.reset();
      toast(serverAvailable ? "Saved to your local workspace." : "Saved in this browser.");
    } catch (err) {
      error.textContent = err.message || "Unable to save this entry.";
    }
  });
}

const recordDialog = $("#record-dialog");
const ingredientDialog = $("#ingredient-dialog");
$("#record-open").onclick = () => { $("#record-form").date.value = localISO(); recordDialog.showModal(); };
$("#ingredient-open").onclick = () => { $("#ingredient-form").expiry.value = localISO(); ingredientDialog.showModal(); };
document.querySelectorAll("[data-close]").forEach((button) => button.addEventListener("click", () => button.closest("dialog").close()));
document.querySelectorAll("dialog").forEach((dialog) => dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); }));
wireForm("#record-form", "#record-dialog", "/api/record", (x) => ({ ...x, prepared: +x.prepared, sold: +x.sold }), "records");
wireForm("#ingredient-form", "#ingredient-dialog", "/api/ingredient", (x) => ({ ...x, qty: +x.qty, reorder: +x.reorder }), "ingredients");
$("#history-toggle").onclick = () => {
  const history = $("#history");
  history.classList.toggle("hidden");
  $("#history-toggle").textContent = history.classList.contains("hidden") ? "Show recent records ↓" : "Hide recent records ↑";
};
$("#formula-help").onclick = () => toast("Forecast = 20% of the oldest of up to 3 recorded days + 30% of the next + 50% of the latest. Review special events and attendance.");
document.querySelectorAll(".nav-link").forEach((link) => link.addEventListener("click", () => {
  document.querySelectorAll(".nav-link").forEach((item) => item.classList.remove("active"));
  link.classList.add("active");
}));
load();

