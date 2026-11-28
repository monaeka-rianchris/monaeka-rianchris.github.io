(() => {
  "use strict";
  const config = window.BACKEND_CONFIG || {};
  const token = new URLSearchParams(location.search).get("guest") || "";
  const validToken = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(token) && token.length <= 120;
  let client;
  let guest = null;
  function configured() {
    try {
      const url = new URL(config.supabaseUrl);
      const key = config.publishableKey || "";
      const publicKey = key.startsWith("sb_publishable_") || (key.startsWith("ey") && JSON.parse(atob(key.split(".")[1].replaceAll("-", "+").replaceAll("_", "/"))).role === "anon");
      return url.protocol === "https:" && publicKey;
    } catch {
      return false;
    }
  }
  function getClient() {
    if (!configured()) throw new Error("Penyimpanan RSVP belum diaktifkan.");
    if (!window.supabase?.createClient) throw new Error("Koneksi undangan belum siap. Muat ulang halaman.");
    if (!client)
      client = window.supabase.createClient(config.supabaseUrl, config.publishableKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(15000) }) },
      });
    return client;
  }
  async function rpc(name, params) {
    const { data, error } = await getClient().rpc(name, params);
    if (error) throw new Error(error.message || "Koneksi bermasalah. Coba kembali.");
    return data;
  }
  const ready = (async () => {
    if (!configured()) return { mode: "offline" };
    if (!validToken) return { mode: token ? "invalid" : "general" };
    try {
      guest = await rpc("get_invitation", { p_token: token });
      return guest ? { mode: "guest", guest } : { mode: "invalid" };
    } catch (error) {
      return { mode: "error", message: error.message };
    }
  })();
  function storedId(storage, key) {
    try {
      const current = storage.getItem(key);
      if (/^[a-f0-9-]{36}$/.test(current || "")) return current;
      const value = crypto.randomUUID();
      storage.setItem(key, value);
      return value;
    } catch {
      return crypto.randomUUID();
    }
  }
  let visitorId, sessionId;
  const tracked = new Set();
  async function track(kind) {
    if (!config.analyticsEnabled || navigator.doNotTrack === "1") return;
    const state = await ready;
    if (state.mode !== "guest" || tracked.has(kind)) return;
    tracked.add(kind);
    try {
      visitorId ||= storedId(localStorage, "invitation-visitor");
      sessionId ||= storedId(sessionStorage, "invitation-session");
      await rpc("record_invitation_event", {
        p_token: token,
        p_visitor: visitorId,
        p_session: sessionId,
        p_kind: kind,
        p_device: innerWidth < 700 ? "mobile" : innerWidth < 1100 ? "tablet" : "desktop",
      });
    } catch {
      /* Analytics tidak menghalangi undangan atau RSVP. */
    }
  }
  window.invitationBackend = Object.freeze({
    ready,
    configured,
    track,
    async submit({ name, message, attendance, partySize }) {
      const state = await ready;
      if (state.mode !== "guest") throw new Error("Gunakan tautan personal dari pengantin untuk mengirim konfirmasi.");
      return rpc("submit_invitation_rsvp", { p_token: token, p_name: name, p_message: message, p_attendance: attendance, p_party_size: Number(partySize) });
    },
  });
  if (validToken) {
    // Hilangkan kode undangan dari URL saat membuka situs lain.
    const policy = document.createElement("meta");
    policy.name = "referrer";
    policy.content = "no-referrer";
    document.head.append(policy);
  }
  track("visit");
})();
