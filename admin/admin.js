const sb = window.sasSupabase;

function escapeHTML(str) {
  return String(str ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));
}

// ---------- LOGIN PAGE ----------
const loginForm = document.getElementById("loginForm");
if (loginForm) {
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("adminEmail").value.trim();
    const password = document.getElementById("adminPassword").value;
    const btn = loginForm.querySelector('button[type="submit"]');

    let errEl = document.getElementById("loginError");
    if (!errEl) {
      errEl = document.createElement("p");
      errEl.id = "loginError";
      errEl.style.cssText = "color:#c62828;font-size:.86rem;font-weight:600;margin-top:4px;";
      loginForm.appendChild(errEl);
    }
    errEl.textContent = "";

    if (btn) { btn.disabled = true; btn.textContent = "Signing in..."; }
    try {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
      window.location.href = "dashboard.html";
    } catch (err) {
      errEl.textContent = err.message || "Invalid email or password.";
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = "Sign in"; }
    }
  });
}

// ---------- DASHBOARD PAGE ----------
const apptBody = document.getElementById("apptBody");
if (apptBody) {
  document.getElementById("todayDate").textContent = new Date().toLocaleDateString("en-UG", {
    weekday: "long", day: "numeric", month: "long", year: "numeric"
  });

  let appts = [];
  let anns = [];
  let searchQuery = "";
  let viewYear = new Date().getFullYear();
  let viewMonth = new Date().getMonth();

  // Mobile drawer
  const shell = document.querySelector(".dash-shell");
  const drawerOpenBtn = document.getElementById("drawerOpen");
  const drawerOverlay = document.getElementById("drawerOverlay");

  function setDrawer(open) {
    if (!shell || !drawerOpenBtn || !drawerOverlay) return;
    shell.classList.toggle("drawer-open", open);
    drawerOverlay.hidden = !open;
    drawerOpenBtn.setAttribute("aria-expanded", String(open));
    document.body.style.overflow = open ? "hidden" : "";
  }

  drawerOpenBtn?.addEventListener("click", () => setDrawer(true));
  drawerOverlay?.addEventListener("click", () => setDrawer(false));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") setDrawer(false);
  });

  // Sign out
  document.querySelectorAll('.dash-side .dash-link').forEach((link) => {
    link.addEventListener("click", async (e) => {
      setDrawer(false);
      if (link.getAttribute("href") === "login.html") {
        e.preventDefault();
        await sb.auth.signOut();
        clearDashboard();                          // empty and hide the page before leaving
        window.location.replace("login.html");     // replace: the dashboard is not kept in the Back button history
      }
    });
  });

  function renderStats() {
    const pending = appts.filter((a) => a.status === "pending").length;
    const approved = appts.filter((a) => a.status === "approved").length;
    document.getElementById("statPending").textContent = pending;
    document.getElementById("statApproved").textContent = approved;
    document.getElementById("statAnn").textContent = anns.length;
    document.getElementById("statTotal").textContent = appts.length;
    const badge = document.getElementById("pendingBadge");
    badge.textContent = pending;
    badge.hidden = pending === 0;                  // no pending requests, no badge
  }

  function renderAppts() {
    const q = searchQuery.toLowerCase();
    const list = appts.filter((a) =>
      `${a.patient_name} ${a.patient_email} ${a.patient_phone} ${a.branch || ""} ${a.department} ${a.reason} ${a.status}`.toLowerCase().includes(q)
    );

    if (!list.length) {
      apptBody.innerHTML = `<tr><td colspan="6" style="color:var(--muted);padding:18px 10px;">No appointment requests yet.</td></tr>`;
      return;
    }

    apptBody.innerHTML = list.map((a) => `
      <tr>
        <td>
          <strong>${escapeHTML(a.patient_name)}</strong>
          <br><small style="color:var(--muted)">${escapeHTML(a.patient_email || "No email")}</small>
          <br><small><a href="tel:${escapeHTML((a.patient_phone || "").replace(/[^0-9+]/g, ""))}" style="color:var(--green);font-weight:700;">${escapeHTML(a.patient_phone || "No phone")}</a></small>
        </td>
        <td>${escapeHTML(a.department)}${a.branch ? `<br><small style="color:var(--muted)">${escapeHTML(a.branch)}</small>` : ""}</td>
        <td>${escapeHTML(a.preferred_date)}${a.visit_type ? `<br><small style="color:var(--muted)">${escapeHTML(a.visit_type)}</small>` : ""}</td>
        <td>${escapeHTML(a.reason)}</td>
        <td><span class="status ${escapeHTML(a.status)}">${escapeHTML(a.status)}</span></td>
        <td>
          <div class="row-actions">
            ${a.status !== "approved" ? `<button class="btn-sm btn-approve" type="button" data-action="approve" data-id="${escapeHTML(a.id)}">Approve</button>` : ""}
            ${a.status !== "declined" ? `<button class="btn-sm btn-decline" type="button" data-action="decline" data-id="${escapeHTML(a.id)}">Decline</button>` : ""}
            <button class="btn-sm btn-del" type="button" data-action="delete" data-id="${escapeHTML(a.id)}">Delete</button>
          </div>
        </td>
      </tr>`).join("");

    apptBody.querySelectorAll("button[data-action]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.id;
        const action = btn.dataset.action;

        if (action === "delete" && !confirm("Delete this appointment request permanently?")) return;

        btn.disabled = true;
        const newStatus = action === "approve" ? "approved" : "declined";

        // .select() returns the changed row, so we can tell if anything really changed
        const result = action === "delete"
          ? await sb.from("appointments").delete().eq("id", id).select()
          : await sb.from("appointments").update({ status: newStatus }).eq("id", id).select();

        if (result.error || !result.data || !result.data.length) {
          alert("Could not update this request: " + (result.error ? result.error.message : "nothing was changed. Please refresh and try again."));
          btn.disabled = false;
          return;
        }

        if (action === "delete") {
          appts = appts.filter((x) => x.id !== id);
        } else {
          const appt = appts.find((x) => x.id === id);
          if (appt) appt.status = newStatus;
        }
        renderAppts();
        renderStats();
      });
    });
  }

  function renderAnns() {
    const q = searchQuery.toLowerCase();
    const listEl = document.getElementById("annList");
    const list = anns.filter((a) =>
      `${a.title} ${a.category} ${a.body} ${a.event_date}`.toLowerCase().includes(q)
    );

    if (!list.length) {
      listEl.innerHTML = `<p style="color:var(--muted)">No announcements found.</p>`;
      return;
    }
    listEl.innerHTML = list.map((a) => `
      <div class="ann-row">
        <div>
          <strong>${escapeHTML(a.title)}</strong>
          <small>${escapeHTML(a.category)} &bull; ${escapeHTML(a.event_date)}</small>
          <p>${escapeHTML(a.body)}</p>
        </div>
        <button class="btn-del" type="button" data-del="${escapeHTML(a.id)}">Delete</button>
      </div>`).join("");

    listEl.querySelectorAll("[data-del]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.del;
        btn.disabled = true;
        const { error } = await sb.from("announcements").delete().eq("id", id);
        if (error) {
          alert("Could not delete: " + error.message);
          btn.disabled = false;
          return;
        }
        anns = anns.filter((x) => x.id !== id);
        renderAnns();
        renderStats();
        renderCalendar();
      });
    });
  }

  function renderCalendar() {
    const months = ["January","February","March","April","May","June","July","August","September","October","November","December"];
    document.getElementById("calMonth").textContent = `${months[viewMonth]} ${viewYear}`;
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const today = new Date();
    const eventDates = new Set(anns.map((a) => a.event_date));

    let html = "";
    for (let i = 0; i < firstDay; i++) html += `<span class="cal-day"></span>`;
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const isToday = d === today.getDate() && viewMonth === today.getMonth() && viewYear === today.getFullYear();
      const hasEvent = eventDates.has(iso);
      html += `<span class="cal-day ${isToday ? "today" : hasEvent ? "has-event" : ""}">${d}</span>`;
    }
    document.getElementById("calDays").innerHTML = html;

    const upEl = document.getElementById("upcomingEvents");
    upEl.innerHTML = anns.slice(0, 3).map((a) => {
      const dt = new Date(a.event_date + "T00:00:00");
      const day = isNaN(dt) ? "--" : dt.getDate();
      const mon = isNaN(dt) ? "" : dt.toLocaleString("en", { month: "short" });
      return `
        <div class="up-item">
          <span class="up-pill">${day}<br>${mon}</span>
          <div><strong>${escapeHTML(a.title)}</strong><span>${escapeHTML(a.category)} &bull; ${escapeHTML(a.event_date)}</span></div>
        </div>`;
    }).join("") || `<p style="color:var(--muted);font-size:.84rem;">No upcoming events.</p>`;
  }

  document.getElementById("prevMonth").addEventListener("click", () => {
    viewMonth--;
    if (viewMonth < 0) { viewMonth = 11; viewYear--; }
    renderCalendar();
  });
  document.getElementById("nextMonth").addEventListener("click", () => {
    viewMonth++;
    if (viewMonth > 11) { viewMonth = 0; viewYear++; }
    renderCalendar();
  });

  document.getElementById("searchInput").addEventListener("input", (e) => {
    searchQuery = e.target.value.trim();
    renderAppts();
    renderAnns();
  });

  // Publish announcement + optional image uploads
  document.getElementById("annForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.target;
    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = "Publishing..."; }

    try {
      const files = Array.from(document.getElementById("annPhoto")?.files || []);
      const image_urls = [];

      for (const file of files) {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const path = `${Date.now()}-${safeName}`;
        const { error: uploadErr } = await sb.storage
          .from("announcement-images")
          .upload(path, file);
        if (uploadErr) throw uploadErr;

        const { data: pub } = sb.storage
          .from("announcement-images")
          .getPublicUrl(path);
        if (pub?.publicUrl) image_urls.push(pub.publicUrl);
      }

      const payload = {
        title: document.getElementById("annTitle").value.trim(),
        event_date: document.getElementById("annDate").value,
        category: document.getElementById("annCat").value,
        body: document.getElementById("annText").value.trim(),
        image_urls
      };

      const { data, error } = await sb
        .from("announcements")
        .insert(payload)
        .select()
        .single();

      if (error) throw error;

      anns.unshift(data);
      form.reset();
      renderAnns();
      renderStats();
      renderCalendar();
    } catch (err) {
      alert("Could not publish announcement: " + (err.message || err));
    } finally {
      if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = "Publish announcement"; }
    }
  });

  // Tab switching
  const tabs = document.querySelectorAll(".dash-tab");
  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const target = tab.dataset.tab;
      tabs.forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      document.getElementById("tab-appointments").hidden = target !== "appointments";
      document.getElementById("tab-announcements").hidden = target !== "announcements";
      document.getElementById("pageTitle").textContent = target === "appointments" ? "Hello, Administrator" : "Announcements";
      document.getElementById("pageSub").textContent = target === "appointments"
        ? "Review appointment requests and publish clinic announcements."
        : "Create, manage, and schedule updates for the website.";
      setDrawer(false);
    });
  });

  // Hide and empty the dashboard (used when signing out, or when there is no session)
  function clearDashboard() {
    appts = [];
    anns = [];
    apptBody.innerHTML = "";
    document.getElementById("annList").innerHTML = "";
    document.documentElement.classList.add("auth-pending");    // hides the whole page (see admin.css)
  }

  // Guard: no session means no dashboard
  async function requireSession() {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) {
      clearDashboard();
      window.location.replace("login.html");
      return false;
    }
    document.documentElement.classList.remove("auth-pending"); // session confirmed, show the page
    return true;
  }

  const refreshBtn = document.getElementById("refreshBtn");
  const lastUpdated = document.getElementById("lastUpdated");

  // Load appointments and announcements from Supabase
  async function loadData() {
    let apptError = null;
    try {
      const apptRes = await sb.from("appointments").select("*").order("created_at", { ascending: false });
      if (apptRes.error) apptError = apptRes.error; else appts = apptRes.data || [];
    } catch (err) {
      apptError = err;
    }

    try {
      const annRes = await sb.from("announcements").select("*").order("event_date", { ascending: false });
      if (!annRes.error) anns = annRes.data || [];
    } catch (err) {
      console.error("Announcements load error:", err);
    }

    renderAppts();
    renderAnns();
    renderStats();
    renderCalendar();

    // If the appointments could not be loaded, say so instead of showing "No appointment requests yet"
    if (apptError) {
      apptBody.innerHTML = `<tr><td colspan="6" style="color:#c62828;padding:18px 10px;">Could not load appointments: ${escapeHTML(apptError.message || String(apptError))}</td></tr>`;
    }

    if (lastUpdated) {
      lastUpdated.textContent = "Updated " + new Date().toLocaleTimeString("en-UG", { hour: "2-digit", minute: "2-digit" });
    }
  }

  // Initial load
  async function initDashboard() {
    if (!(await requireSession())) return;
    await loadData();
  }

  initDashboard();

  // Refresh button: reload everything right now
  refreshBtn?.addEventListener("click", async () => {
    refreshBtn.disabled = true;
    refreshBtn.textContent = "Refreshing...";
    try {
      await loadData();
    } finally {
      refreshBtn.disabled = false;
      refreshBtn.textContent = "Refresh";
    }
  });

  // New requests arrive while the dashboard is open: reload every 30 seconds, and whenever you come back to this tab
  setInterval(() => { if (!document.hidden) loadData(); }, 30000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) loadData(); });

  // Back button: the browser can bring back the old page without running the code again, so check again
  window.addEventListener("pageshow", (e) => { if (e.persisted) requireSession(); });

  // Signed out in another tab, or the session ended
  sb.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") {
      clearDashboard();
      window.location.replace("login.html");
    }
  });
}