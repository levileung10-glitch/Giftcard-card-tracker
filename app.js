const $ = id => document.getElementById(id);
const notice = message => { $("notice").textContent = message || ""; };

async function api(url, options = {}) {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || `Request failed (${response.status})`);
  }
  return response.status === 204 ? null : response.json();
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, ch => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[ch]));
}

async function refresh() {
  const [cards, events] = await Promise.all([api("/api/cards"), api("/api/events")]);
  $("card-count").textContent = cards.length;
  $("active-count").textContent = cards.filter(c => c.last_status === "active").length;
  $("cards").innerHTML = cards.length ? cards.map(card => `
    <article class="card">
      <div><strong>${escapeHtml(card.label)}</strong>
        <span class="muted">${escapeHtml(card.brand)} · •••• ${escapeHtml(card.last4)}</span>
        <div class="status ${card.last_status === "active" ? "active" : ""}">
          ${statusText(card.last_status)}${card.last_balance ? " · " + escapeHtml(card.last_balance) : ""}
        </div>
      </div>
      <button data-delete="${card.id}" aria-label="Remove ${escapeHtml(card.label)}">Remove</button>
    </article>`).join("") : '<p class="muted">No cards added yet.</p>';
  $("events").innerHTML = events.length ? events.map(e =>
    `<div class="event"><strong>${escapeHtml(e.card_label)}</strong> — ${escapeHtml(e.message)} <span class="muted">(${escapeHtml(e.created_at)})</span></div>`
  ).join("") : '<p class="muted">No activity yet.</p>';
}

function statusText(status) {
  return ({
    waiting: "Waiting for activation",
    active: "Active",
    integration_needed: "Retailer integration needed",
    check_error: "Last check failed"
  })[status] || status;
}

$("add-form").addEventListener("submit", async event => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.currentTarget));
  try {
    await api("/api/cards", { method: "POST", body: JSON.stringify(data) });
    event.currentTarget.reset();
    notice("Card added. It will be checked when an authorised retailer integration is available.");
    await refresh();
  } catch (err) { notice(err.message); }
});

$("cards").addEventListener("click", async event => {
  const id = event.target.dataset.delete;
  if (!id) return;
  try { await api(`/api/cards/${id}`, { method: "DELETE" }); await refresh(); }
  catch (err) { notice(err.message); }
});

$("check-now").addEventListener("click", async () => {
  try {
    const result = await api("/api/check-now", { method: "POST", body: "{}" });
    notice(result.message);
    await refresh();
  } catch (err) { notice(err.message); }
});

$("enable-push").addEventListener("click", async () => {
  try {
    const config = await api("/api/config");
    if (!config.pushConfigured) throw new Error("Push is not configured yet. Add VAPID keys to the server .env file.");
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) throw new Error("This browser does not support web push.");
    const permission = await Notification.requestPermission();
    if (permission !== "granted") throw new Error("Notification permission was not granted.");
    const registration = await navigator.serviceWorker.register("/sw.js");
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(config.vapidPublicKey)
    });
    await api("/api/push/subscribe", { method: "POST", body: JSON.stringify(subscription) });
    notice("Push notifications enabled for this browser.");
  } catch (err) { notice(err.message); }
});

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - base64String.length % 4) % 4);
  const raw = atob((base64String + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map(ch => ch.charCodeAt(0)));
}

refresh().catch(err => notice(err.message));
setInterval(() => refresh().catch(() => {}), 30000);
