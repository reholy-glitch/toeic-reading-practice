/* Cloud sync layer for TOEIC Reading Interactive Practice.
 *
 * The practice app stores progress in localStorage under keys like
 * "toeic_practice_v3" / "toeic_practice_v3_test3" plus
 * "toeic_practice_active_test". Scores are derived from those records,
 * so syncing the localStorage payload syncs progress AND scores.
 *
 * Behaviour:
 *  - Not configured / not signed in: app works exactly as before (local only).
 *  - Signed in: local writes are debounced and upserted to Supabase.
 *  - On sign-in / page load: cloud rows newer than the local copy replace it
 *    (last-write-wins per test), then the page reloads once to re-render.
 */
(function () {
  var cfg = window.TOEIC_SYNC_CONFIG || {};
  var SYNC_KEYS = {
    toeic_practice_v3: "test2",
    toeic_practice_v3_test3: "test3",
    toeic_practice_active_test: "active_test"
  };
  var META_KEY = "toeic_sync_meta";
  var applyingRemote = false;
  var client = null;
  var user = null;
  var pushTimer = null;
  var statusEl = null;
  var authBtn = null;

  function meta() {
    try { return JSON.parse(localStorage.getItem(META_KEY) || "{}"); }
    catch (e) { return {}; }
  }
  function setMeta(m) {
    try { localStorage.setItem(META_KEY, JSON.stringify(m)); } catch (e) {}
  }
  function setStatus(text) {
    if (statusEl) statusEl.textContent = text;
  }

  function buildBar() {
    var bar = document.createElement("div");
    bar.style.cssText =
      "position:fixed;right:12px;bottom:12px;z-index:60;display:flex;gap:8px;" +
      "align-items:center;background:#0f172a;color:#e2e8f0;border-radius:999px;" +
      "padding:6px 8px 6px 14px;font-size:12px;box-shadow:0 8px 24px rgba(0,0,0,.25);" +
      "font-family:'Inter','Noto Sans TC',sans-serif";
    statusEl = document.createElement("span");
    statusEl.textContent = "☁️ 雲端同步";
    authBtn = document.createElement("button");
    authBtn.type = "button";
    authBtn.style.cssText =
      "background:#2563eb;color:#fff;border:0;border-radius:999px;" +
      "padding:5px 12px;font-size:12px;font-weight:600;cursor:pointer";
    authBtn.textContent = "登入同步";
    authBtn.addEventListener("click", onAuthClick);
    bar.appendChild(statusEl);
    bar.appendChild(authBtn);
    document.body.appendChild(bar);
  }

  function refreshBar() {
    if (!authBtn) return;
    if (!client) {
      setStatus("☁️ 雲端同步尚未設定（本機模式）");
      authBtn.style.display = "none";
    } else if (user) {
      setStatus("☁️ 已同步：" + (user.email || ""));
      authBtn.textContent = "登出";
      authBtn.style.display = "";
    } else {
      setStatus("☁️ 登入後跨裝置同步進度");
      authBtn.textContent = "登入同步";
      authBtn.style.display = "";
    }
  }

  async function onAuthClick() {
    if (!client) return;
    if (user) {
      await client.auth.signOut();
      user = null;
      refreshBar();
      return;
    }
    var email = window.prompt("輸入 email（第一次使用會自動建立帳號）：");
    if (!email) return;
    var password = window.prompt("輸入密碼（至少 6 個字元）：");
    if (!password) return;
    setStatus("☁️ 登入中…");
    var res = await client.auth.signInWithPassword({ email: email, password: password });
    if (res.error) {
      var up = await client.auth.signUp({ email: email, password: password });
      if (up.error) {
        window.alert("登入失敗：" + up.error.message);
        refreshBar();
        return;
      }
      if (!up.data.session) {
        window.alert("帳號已建立，請到信箱點確認連結後再登入。");
        refreshBar();
        return;
      }
      res = up;
    }
    user = res.data.user;
    refreshBar();
    await pull();
    schedulePush();
  }

  async function pull() {
    if (!client || !user) return;
    var res = await client.from("progress").select("test_id,data,updated_at");
    if (res.error || !res.data) return;
    var m = meta();
    var changed = false;
    res.data.forEach(function (row) {
      var key = Object.keys(SYNC_KEYS).find(function (k) { return SYNC_KEYS[k] === row.test_id; });
      if (!key) return;
      var localTs = m[key] || 0;
      var remoteTs = Date.parse(row.updated_at) || 0;
      if (remoteTs > localTs && row.data && typeof row.data.value === "string") {
        applyingRemote = true;
        try { localStorage.setItem(key, row.data.value); } catch (e) {}
        applyingRemote = false;
        m[key] = remoteTs;
        changed = true;
      }
    });
    setMeta(m);
    if (changed && !sessionStorage.getItem("toeic_sync_reloaded")) {
      sessionStorage.setItem("toeic_sync_reloaded", "1");
      window.location.reload();
    }
  }

  async function push() {
    if (!client || !user) return;
    var rows = [];
    var m = meta();
    Object.keys(SYNC_KEYS).forEach(function (key) {
      var value = null;
      try { value = localStorage.getItem(key); } catch (e) {}
      if (value == null) return;
      rows.push({
        user_id: user.id,
        test_id: SYNC_KEYS[key],
        data: { value: value },
        updated_at: new Date(m[key] || Date.now()).toISOString()
      });
    });
    if (!rows.length) return;
    var res = await client.from("progress").upsert(rows, { onConflict: "user_id,test_id" });
    if (!res.error) setStatus("☁️ 已同步：" + (user.email || ""));
  }

  function schedulePush() {
    if (!client || !user) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(push, 1500);
  }

  // Intercept the app's localStorage writes to trigger sync.
  var origSetItem = localStorage.setItem.bind(localStorage);
  localStorage.setItem = function (key, value) {
    origSetItem(key, value);
    if (applyingRemote || !(key in SYNC_KEYS)) return;
    var m = meta();
    m[key] = Date.now();
    // Write meta through the original setter to avoid recursion.
    try { origSetItem(META_KEY, JSON.stringify(m)); } catch (e) {}
    schedulePush();
  };

  async function init() {
    buildBar();
    if (!cfg.supabaseUrl || !cfg.supabaseAnonKey || !window.supabase) {
      refreshBar();
      return;
    }
    client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
    var res = await client.auth.getSession();
    user = res.data && res.data.session ? res.data.session.user : null;
    refreshBar();
    if (user) {
      await pull();
      schedulePush();
    }
    window.addEventListener("online", schedulePush);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
