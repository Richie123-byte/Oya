"use strict";

function el(tag, cls, text, parent = list) {
  const e = document.createElement(tag);
  e.className = cls; e.textContent = text;
  if (cls.startsWith("av")) e.style.background = `hsl(${[...text].reduce((h, c) => h + c.charCodeAt(0) * 47, 200) % 360} 55% 42%)`;
  parent.append(e);
  return e;
}

function clear() {
  view++;
  $("dealform").hidden = true;
  $("reqform").hidden = true;
  $("wipe").hidden = true;
  $("acceptbar").hidden = true;
  $("detail").hidden = true;
  $("emojis").hidden = true;
  $("newgroup").hidden = $("pick").hidden = $("qr").hidden = true;
  replyTo = null; $("replybar").hidden = $("friend").hidden = true;
  $("title").onclick = null; $("title").className = "";
  Object.values(players).forEach(p => p.pause());
  $("msgmenu").hidden = true;
  closeViewer();
  stops.forEach(s => s()); stops = [];
  if (rec) { rec.cancelled = true; rec.stop(); }
  list.replaceChildren();
  $("story").hidden = $("sell").hidden = $("menu").hidden = $("privacy").hidden = $("del").hidden = $("profile").hidden = $("find").hidden = true;
}

function screen(title, inChat) {
  clear();
  $("title").textContent = title;
  if (title === "Oya") { $("title").innerHTML = LOGO; $("title").setAttribute("aria-label", "Oya"); } else $("title").removeAttribute("aria-label");
  $("send").hidden = $("back").hidden = $("callbtn").hidden = $("more").hidden = $("vidbtn").hidden = !inChat;
  nav.hidden = $("out").hidden = $("prof").hidden = $("bell").hidden = inChat;
  list.className = inChat ? "chat" : "";
}

function openChat(uid, name, biz) {
  screen(name, true);
  $("callbtn").onclick = () => startCall(uid, name, false);
  $("vidbtn").onclick = () => startCall(uid, name, true);
  $("more").onclick = () => {
    const ref = doc(db, "users", auth.currentUser.uid, "blocked", uid), was = blocked.has(uid);
    $("blockbtn").textContent = (was ? "Unblock " : "Block ") + name;
    $("blockbtn").onclick = () => { (was ? deleteDoc(ref) : setDoc(ref, {at: serverTimestamp()})).catch(fail); $("menu").hidden = true; };
    $("reportbtn").onclick = () => report(uid, "");
    $("menu").hidden = false;
  };
  chatId = idWith(uid) + (biz ? "_biz" : "");
  if (!biz) addContact(uid);
  else setDoc(metaRef(chatId, auth.currentUser.uid), {open: true}, {merge: true}).catch(() => {});
  if (biz) $("callbtn").hidden = $("vidbtn").hidden = true;
  let cut = 0;
  $("delchat").onclick = () => { $("menu").hidden = true; askClear([{uid, biz}], () => openChat(uid, name, biz)); };
  $("accepttext").textContent = `Add ${name}? They can then call you and see your Vibes.`;
  $("acceptbtn").onclick = () => accept(uid);
  stops.push(onSnapshot(doc(db, "users", auth.currentUser.uid, "contacts", uid), d => { $("acceptbar").hidden = biz || d.data()?.mine === true; cut = d.data()?.[biz ? "clearedBiz" : "cleared"]?.toMillis() ?? 0; draw(); }, () => {}));
  $("locbtn").onclick = () => shareLocation(idWith(uid) + (biz ? "_biz" : ""));
  let presence = {}, isTyping = false;
  const header = () => {
    $("title").textContent = "";
    const face = el("span", "av", name[0].toUpperCase(), $("title"));
    if (presence.photo?.startsWith("data:image/")) { face.textContent = ""; el("img", "", "", face).src = presence.photo; }
    const label = el("span", "", name, $("title"));
    const sub = isTyping ? "typing…" : prefs.hideSeen ? "" : seenText(presence);
    if (sub) el("small", "sub", sub, label);
  };
  $("title").className = "peer";
  $("title").onclick = () => profile(uid, name);
  const wall = () => { try { return Number(localStorage.getItem("wall")) || 0; } catch (e) { return 0; } };
  list.dataset.wall = wall();
  $("wallbtn").onclick = () => {
    const next = (wall() + 1) % 4;
    try { localStorage.setItem("wall", next); } catch (e) {}
    list.dataset.wall = next; $("menu").hidden = true;
  };
  stops.push(onSnapshot(cardRef(uid), d => { presence = d.data() ?? {}; header(); }, () => {}));
  const tick = setInterval(header, 30000);
  stops.push(() => clearInterval(tick));
  const id = chatId, me = auth.currentUser.uid;
  let msgs, secure, seq = 0, readAt = 0, lastTyping, lastSeen, timer;
  const draw = () => {
    if (!msgs) return;
    list.replaceChildren();
    if (secure !== undefined) {
      const note = el("button", "day", secure ? "🔒 New messages are end-to-end encrypted" : stored ? "🔓 Not encrypted on this phone · unlock in Profile" : "🔓 Not encrypted · set up in Profile");
      if (!secure) note.onclick = () => setupKeys(me, true);
    }
    if (msgs.length >= count) el("button", "chip", "Load earlier messages").onclick = () => { count += 50; older = true; listen(); };
    let day = "";
    msgs.filter(d => (d.data().at?.toMillis() ?? Date.now()) > cut && !hiddenIds().has(d.id)).forEach(d => {
      const m = d.data(), mine = m.from === me, date = m.at?.toDate() ?? new Date();
      const label = date.toDateString() === new Date().toDateString() ? "Today" : date.toLocaleDateString([], {day: "numeric", month: "short"});
      if (label !== day) el("div", "day", day = label);
      const b = el("div", mine ? "msg me" : "msg", "");
      if (m.reply) {
        const quote = el("div", "quote", "", b);
        el("b", "", m.reply.from === me ? "You" : name, quote); el("div", "", m.reply.text, quote);
      }
      if (m.forwarded) el("div", "fwd", "↪ Forwarded", b);
      if (m.loc) place(b, m.loc);
      else if (m.audio?.startsWith("data:audio/")) voice(b, d.id, m);
      else if (m.photo?.startsWith("data:image/")) { const img = el("img", "", "", b); img.src = m.photo; img.alt = "Photo"; img.onload = () => list.scrollTop = list.scrollHeight; }
      else words(b, m.text);
      const tick = !mine ? "" : m.at && readAt >= m.at.toMillis() ? " ✓✓" : " ✓";
      el("small", "", (m.enc ? "🔒 " : "") + (m.edited ? "edited · " : "") + time(m) + tick, b);
      const reacts = Object.values(m.react ?? {}).filter(Boolean);
      if (reacts.length) el("span", "react", reacts.join(""), b);
      b.onclick = e => {
        $("mreply").hidden = false; $("mfwd").onclick = () => forward(m);
        $("mreply").onclick = () => {
          $("msgmenu").hidden = true;
          replyTo = {from: m.from, text: (m.text || (m.audio ? "🎤 Voice note" : m.loc ? "📍 Location" : "📷 Photo")).slice(0, 120)};
          $("replytext").textContent = "Replying: " + replyTo.text;
          $("replybar").hidden = false; $("text").focus();
        };
        $("reacts").replaceChildren();
        for (const r of ["❤️", "👍", "😂", "🔥", "🙏"]) el("button", "", r, $("reacts")).onclick = () => {
          $("msgmenu").hidden = true;
          updateDoc(d.ref, {["react." + me]: m.react?.[me] === r ? "" : r}).catch(fail);
        };
        el("button", "", "＋", $("reacts")).onclick = () => {
          $("msgmenu").hidden = true;
          pickEmoji(r => updateDoc(d.ref, {["react." + me]: r}).catch(fail));
        };
        $("mhide").onclick = () => hideMessage(d.id, b);
        $("medit").hidden = !mine || !m.text || m.locked; $("mdel").hidden = !mine;
        $("medit").onclick = () => {
          $("msgmenu").hidden = true;
          const text = prompt("Edit message", m.text)?.trim().slice(0, 2000);
          if (text && text !== m.text) {
            if (!m.enc) updateDoc(d.ref, {text, edited: true}).catch(fail);
            else seal(id, {text, reply: m.reply, forwarded: m.forwarded}).then(x => x && updateDoc(d.ref, {...x, edited: true})).catch(fail);
          }
        };
        $("mdel").onclick = () => { $("msgmenu").hidden = true; deleteDoc(d.ref).catch(fail); };
        $("msgmenu").hidden = false;
      };
    });
  };
  keys.delete(id);
  const v0 = view;
  chatKey(id).then(k => { if (v0 === view) { secure = !!k; draw(); } }).catch(() => {});
  let count = 50, older = false, unsub;
  stops.push(() => unsub?.());
  const listen = () => { unsub?.(); unsub = onSnapshot(query(messages(id), orderBy("at", "desc"), limit(count)), async snap => {
    const turn = ++seq, got = await Promise.all([...snap.docs].reverse().map(d => plain(id, d)));
    if (turn !== seq || v0 !== view) return;
    msgs = got; draw();
    list.scrollTop = older ? 0 : list.scrollHeight;
    older = false;
    const newest = msgs.at(-1);
    if (!newest || document.hidden) return;
    markRead(id, newest.data().at?.toMillis() ?? Date.now()); unread[biz ? "biz:" + uid : uid] = 0; showBadges();
    if (!prefs.noReads && newest.data().from === uid && newest.id !== lastSeen) {
      lastSeen = newest.id;
      setDoc(metaRef(id, me), {read: serverTimestamp()}, {merge: true}).catch(() => {});
    }
  }, fail); };
  listen();
  stops.push(() => clearTimeout(timer));
  stops.push(onSnapshot(metaRef(id, uid), d => {
    const m = d.data() ?? {}, typing = m.typing?.toMillis() ?? 0;
    readAt = m.read?.toMillis() ?? 0;
    if (lastTyping !== undefined && typing && typing !== lastTyping) {
      isTyping = true; header();
      clearTimeout(timer); timer = setTimeout(() => { isTyping = false; header(); }, 4000);
    }
    lastTyping = typing; draw();
  }, () => {}));
}

function send(data, id = chatId) {
  const body = {...data, ...(id === chatId && replyTo ? {reply: replyTo} : {})};
  replyTo = null; $("replybar").hidden = true;
  return (async () => {
    const sealed = id.startsWith("g:") ? null : await seal(id, body);
    if (!id.startsWith("g:")) {
      const peer = id.split("_").find(u => u !== auth.currentUser.uid);
      if (!id.endsWith("_biz")) accept(peer);
    }
    try { await addDoc(messages(id), {...(sealed ?? body), from: auth.currentUser.uid, at: serverTimestamp()}); }
    catch (e) {
      if (e.code !== "permission-denied" || id.startsWith("g:")) throw e;
      alert("Message not sent. They may only accept messages from connections: send a request from their profile.");
    }
  })().catch(fail);
}

function vault(mode, job) {
  return new Promise((done, no) => {
    const db1 = indexedDB.open("oya-keys", 1);
    db1.onupgradeneeded = () => db1.result.createObjectStore("keys");
    db1.onerror = () => no(db1.error);
    db1.onsuccess = () => {
      const req = job(db1.result.transaction("keys", mode).objectStore("keys"));
      req.onsuccess = () => done(req.result); req.onerror = () => no(req.error);
    };
  });
}

async function passKey(password, salt) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256"}, base, {name: "AES-GCM", length: 256}, false, ["encrypt", "decrypt"]);
}

async function keep(uid, jwk, x) {
  myKey = await crypto.subtle.importKey("jwk", jwk, curve, false, ["deriveKey"]);
  keys.clear();
  await vault("readwrite", store => store.put({key: myKey, x}, uid)).catch(() => {});
}

function askPassword() {
  $("ltitle").textContent = stored ? "Unlock your chats" : "Protect your chats";
  $("ltext").textContent = stored ? "Enter your recovery password to read encrypted chats on this device."
    : "Create a recovery password, different from your login one. Write it down: we cannot reset it, and without it a new phone cannot read old chats.";
  $("lfresh").hidden = !stored; $("lpass").value = ""; $("lock").hidden = false;
}

async function setupKeys(uid, asked) {
  try {
    stored = (await getDoc(keyRef(uid))).data();
    const saved = await vault("readonly", store => store.get(uid)).catch(() => null);
    if (saved && saved.x === stored?.x) myKey = saved.key; else if (asked) askPassword();
    return "";
  } catch (e) { return e.code || e.message; }
}

async function chatKey(chat) {
  await keyReady;
  if (!myKey) return null;
  if (!keys.has(chat)) {
    const peer = chat.split("_").find(u => u !== auth.currentUser.uid);
    const pub = (await getDoc(doc(db, "users", peer))).data()?.pub;
    if (!pub) return null;
    const theirs = await crypto.subtle.importKey("jwk", pub, curve, false, []);
    keys.set(chat, await crypto.subtle.deriveKey({name: "ECDH", public: theirs}, myKey, {name: "AES-GCM", length: 256}, false, ["encrypt", "decrypt"]));
  }
  return keys.get(chat);
}

async function seal(chat, body) {
  const key = await chatKey(chat);
  if (!key) return null;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const enc = await crypto.subtle.encrypt({name: "AES-GCM", iv}, key, new TextEncoder().encode(JSON.stringify(body)));
  return {enc: Bytes.fromUint8Array(new Uint8Array(enc)), iv: Bytes.fromUint8Array(iv)};
}

async function plain(chat, d) {
  let m = d.data();
  if (m.enc) {
    try {
      const raw = await crypto.subtle.decrypt({name: "AES-GCM", iv: m.iv.toUint8Array()}, await chatKey(chat), m.enc.toUint8Array());
      m = {...m, ...JSON.parse(new TextDecoder().decode(raw))};
    } catch (e) { m = {...m, text: "🔒 Encrypted message", locked: true}; }
  }
  return {id: d.id, ref: d.ref, data: () => m};
}

function voice(bubble, id, m) {
  const a = players[id] ??= new Audio(m.audio);
  const box = el("div", "voice", "", bubble), button = el("button", "", "▶", box), wave = el("span", "wave", "", box);
  for (let i = 0; i < 24; i++) el("i", "", "", wave).style.height = 6 + (id.charCodeAt(i % id.length) * (i + 3)) % 18 + "px";
  const length = el("span", "", m.secs ? span(m.secs) : "", box);
  const paint = () => {
    const total = m.secs || (isFinite(a.duration) ? a.duration : 0), part = total ? a.currentTime / total : 0;
    button.textContent = a.paused ? "▶" : "❚❚";
    [...wave.children].forEach((bar, i) => bar.classList.toggle("played", i / 24 < part));
    length.textContent = !a.paused ? span(a.currentTime) : m.secs ? span(m.secs) : "";
  };
  a.ontimeupdate = a.onplay = a.onpause = a.onended = paint;
  paint();
  button.onclick = e => {
    e.stopPropagation();
    if (!a.paused) return a.pause();
    Object.values(players).forEach(p => p.pause());
    a.play().catch(() => alert("This voice note can't play on this phone."));
  };
}

async function record() {
  const id = chatId;
  const stream = await navigator.mediaDevices.getUserMedia({audio: true});
  const r = new MediaRecorder(stream, {audioBitsPerSecond: 24000}), parts = [];
  r.ondataavailable = e => parts.push(e.data);
  r.onstop = () => {
    stream.getTracks().forEach(t => t.stop());
    clearTimeout(r.timer);
    rec = null; setGo("mic"); $("text").placeholder = "Message";
    if (r.cancelled) return;
    const file = new FileReader();
    file.onload = () => file.result.length < 900000 ? send({audio: file.result, secs: Math.max(1, Math.round((Date.now() - r.started) / 1000))}, id) : alert("Voice note too long.");
    file.readAsDataURL(new Blob(parts, {type: r.mimeType || "audio/webm"}));
  };
  r.start(); r.started = Date.now(); rec = r;
  r.timer = setTimeout(() => r.state === "recording" && r.stop(), 60000);
  setGo("stop"); $("text").placeholder = "Recording… tap stop to send";
}

let reporting;
function report(about, item, after) {
  reporting = {about, item, after};
  $("report").reset(); $("menu").hidden = true; $("report").hidden = false;
}

async function saveCard(data) {
  await setDoc(cardRef(auth.currentUser.uid), data, {merge: true});
  await setDoc(doc(db, "users", auth.currentUser.uid), {photo: deleteField(), about: deleteField()}, {merge: true});
}

async function wipe(q) { for (const d of (await getDocs(q)).docs) await deleteDoc(d.ref); }

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  $("theme").textContent = theme === "dark" ? "Use white theme" : "Use dark theme";
  try { localStorage.setItem("theme2", theme); } catch (e) {}
}

function setGo(k) { $("go").innerHTML = svg(k); }

function lastRead(id) { try { return Number(localStorage.getItem("read-" + id)) || 0; } catch (e) { return 0; } }

function markRead(id, t) { try { localStorage.setItem("read-" + id, t); } catch (e) {} }

function showBadges() {
  const me2 = nav.querySelector('[data-t="Profile"]');
  if (me2) {
    const dot = me2.querySelector(".badge") ?? el("span", "badge", "", me2);
    dot.textContent = dealAlerts; dot.hidden = !dealAlerts;
  }
  const label = n => n > 9 ? "9+" : String(n);
  const tab = nav.querySelector('[data-t="Chats"]');
  const mark = tab.querySelector(".badge") ?? el("span", "badge", "", tab);
  const total = Object.values(unread).reduce((a, b) => a + b, 0);
  $("bell").classList.toggle("new", total + missed + asks > 0);

  mark.textContent = label(total + missed); mark.hidden = !(total + missed);
  list.querySelectorAll(".row[data-uid]").forEach(row => {
    const n = unread[row.dataset.uid] || 0, badge = row.querySelector(".badge");
    badge.textContent = label(n); badge.hidden = !n;
  });
}

function watchUnread(me) {
  watchers.groups = onSnapshot(query(collection(db, "groups"), where("members", "array-contains", me)), snap => snap.docs.forEach(g => {
    const key = "g:" + g.id;
    if (watchers[key]) return;
    let first = true;
    watchers[key] = onSnapshot(query(messages(key), orderBy("at", "desc"), limit(10)), s => {
      if (!lastRead(key)) markRead(key, Date.now());
      const since = lastRead(key), isNew = m => m.from !== me && (m.at?.toMillis() ?? 0) > since;
      unread[key] = chatId === key && !$("back").hidden ? 0 : s.docs.filter(d => isNew(d.data())).length;
      let quiet = false; try { quiet = !!localStorage.getItem("mute-" + key); } catch (e) {}
      if (!first && !quiet && unread[key] && s.docChanges().some(c => c.type === "added" && isNew(c.doc.data()))) beep();
      first = false; showBadges();
    }, () => {});
  }), () => {});
  const due = {};
  for (const side of ["buyer", "seller"]) watchers["deals-" + side] = onSnapshot(query(collection(db, "deals"), where(side, "==", me), limit(50)), s => {
    due[side] = s.docs.filter(needsMe).length;
    dealAlerts = (due.buyer || 0) + (due.seller || 0); showBadges();
  }, () => {});
  watchers.calls = onSnapshot(query(collection(db, "users", me, "history"), orderBy("at", "desc"), limit(20)), snap => {
    const since = lastRead("calls");
    missed = snap.docs.filter(d => { const m = d.data(); return !m.out && !m.answered && (m.at?.toMillis() ?? Date.now()) > since; }).length;
    showBadges();
  }, () => {});
  const watch = (key, id) => {
    if (watchers[key]) return;
    const uid = key.replace("biz:", "");
    if (key === uid && !lastRead(id)) markRead(id, Date.now());
    let first = true;
    watchers[key] = onSnapshot(query(messages(id), orderBy("at", "desc"), limit(10)), snap => {
      if (chatId === id && !$("back").hidden && !document.hidden && snap.docs[0])
        markRead(id, snap.docs[0].data().at?.toMillis() ?? Date.now());
      const since = lastRead(id);
      const isNew = m => m.from === uid && (m.at?.toMillis() ?? 0) > since;
      unread[key] = snap.docs.filter(d => isNew(d.data())).length;
      if (!first && snap.docChanges().some(c => c.type === "added" && isNew(c.doc.data()))) beep();
      first = false;
      showBadges();
    }, () => {});
  };
  stopContacts = onSnapshot(contactsOf(me), contacts => (asks = contacts.docs.filter(d => d.data().request && !d.data().mine).length, showBadges(), bizIds = new Set(contacts.docs.filter(isBiz).map(c => c.id)), contacts.docs.forEach(c => {
    watch(c.id, idWith(c.id));
    if (isBiz(c)) watch("biz:" + c.id, idWith(c.id) + "_biz");
  })), fail);
}

function seenText(c) {
  const at = c.seen?.toDate();
  if (!at) return "";
  if (c.online && Date.now() - at < 150000) return "online";
  const day = at.toDateString() === new Date().toDateString() ? "today" : at.toLocaleDateString([], {day: "numeric", month: "short"});
  return `last seen ${day} ${at.toLocaleTimeString([], {hour: "2-digit", minute: "2-digit"})}`;
}

async function people() {
  const ids = (await getDocs(contactsOf(auth.currentUser.uid))).docs.map(d => d.id).filter(id => !blocked.has(id));
  return (await Promise.all(ids.map(async id => ({id, name: await nameOf(id)})))).filter(p => p.name);
}

async function forward(m) {
  $("msgmenu").hidden = true;
  try {
    const [friends, mine] = await Promise.all([people(), getDocs(myGroups())]);
    const data = {forwarded: true};
    for (const k of ["text", "photo", "audio", "secs", "loc"]) if (m[k]) data[k] = m[k];
    const box = $("targets");
    $("ptitle").textContent = "Forward to"; box.replaceChildren();
    const find = el("input", "", "", box); find.placeholder = "Search people and groups";
    const all = [...friends.map(p => [idWith(p.id), p.name]), ...mine.docs.map(d => ["g:" + d.id, "👥 " + d.data().name])];
    all.forEach(([to, name]) => {
      const row = el("label", "pickrow", "", box);
      el("span", "av", name.replace("👥 ", "")[0].toUpperCase(), row); el("span", "", name, row);
      const tick = el("input", "", "", row); tick.type = "checkbox"; tick.value = to;
    });
    const go = el("button", "primary", "Select chats", box); go.disabled = true;
    const chosen = () => [...box.querySelectorAll("input:checked")].map(x => x.value);
    box.onchange = () => { const n = chosen().length; go.disabled = !n; go.textContent = n ? `Forward to ${n}` : "Select chats"; };
    find.oninput = () => box.querySelectorAll(".pickrow").forEach(r => r.hidden = !r.textContent.toLowerCase().includes(find.value.toLowerCase()));
    go.onclick = async () => {
      const to = chosen(); go.disabled = true; $("pick").hidden = true;
      for (const id of to) await send(data, id);
      alert(`Forwarded to ${to.length}.`);
    };
    $("pick").hidden = false;
  } catch (e) { fail(e); }
}

function words(bubble, text = "") {
  const only = /\p{Extended_Pictographic}/u.test(text) && /^[\p{Extended_Pictographic}\p{Emoji_Modifier}\u200d\ufe0f\s]+$/u.test(text) && [...text].length <= 8;
  el("span", only ? "big" : "", text, bubble);
}

function emojiGrid(panel, tab, pick) {
  panel.replaceChildren();
  el("div", "ebrand", "Oya Emojis", panel);
  const tabs = el("div", "etabs", "", panel), grid = el("div", "egrid", "", panel);
  for (const key in sets) {
    const b = el("button", key === tab ? "on" : "", key, tabs);
    b.type = "button"; b.onclick = () => emojiGrid(panel, key, pick);
  }
  for (const face of sets[tab]) { const b = el("button", "", face, grid); b.type = "button"; b.onclick = () => pick(face); }
}
function emojiPanel(tab) {
  emojiGrid($("emojis"), tab, face => {
    const box = $("text"), at = box.selectionStart ?? box.value.length;
    if (box.value.length + face.length > 2000) return;
    box.setRangeText(face, at, box.selectionEnd ?? at, "end");
    setGo("send");
  });
}
function pickEmoji(done) {
  const sheet = $("emopick"), panel = $("emogrid");
  sheet.hidden = false;
  emojiGrid(panel, "😀", face => { sheet.hidden = true; done(face); });
  $("emoclose").onclick = () => sheet.hidden = true;
}

function place(bubble, {lat, lng}) {
  const link = el("a", "place", "📍 Location · Open map", bubble);
  link.href = `https://www.google.com/maps?q=${Number(lat)},${Number(lng)}`; link.target = "_blank"; link.rel = "noopener";
  link.onclick = e => e.stopPropagation();
}

function shareLocation(chat) {
  $("menu").hidden = true;
  if (!confirm("Send where you are now to this chat?")) return;
  navigator.geolocation.getCurrentPosition(p => send({loc: {lat: p.coords.latitude, lng: p.coords.longitude}}, chat),
    () => alert("Allow location access in your browser's site settings, then try again."), {enableHighAccuracy: true, timeout: 15000});
}

async function checkUpdate() {
  if (document.hidden || call) return;
  try {
    const reply = await fetch(location.pathname, {method: "HEAD", cache: "no-store"});
    const live = Date.parse(reply.headers.get("last-modified"));
    if (!(live > Date.parse(document.lastModified) + 2000) || sessionStorage.getItem("updated") === String(live)) return;
    sessionStorage.setItem("updated", live);
    const next = new URL(location.href);
    next.searchParams.set("u", live);
    location.replace(next);
  } catch (e) {}
}

function askClear(chats, after) {
  if (!chats.length) return alert("No chats to delete.");
  $("wtitle").textContent = chats.length > 1 ? `Delete all ${chats.length} chats?` : "Delete this chat?";
  const run = async everyone => {
    $("wipe").hidden = true;
    if (!confirm(everyone === "both" ? "Permanently delete BOTH people's messages? This cannot be undone." : everyone ? "Remove your sent messages for everyone too? This cannot be undone." : "Delete from your view? This cannot be undone.")) return;
    const me = auth.currentUser.uid;
    try {
      for (const {uid, biz} of chats) {
        const chat = idWith(uid) + (biz ? "_biz" : "");
        if (everyone) await wipe(query(messages(chat), where("from", "==", me)));
        await setDoc(doc(db, "users", me, "contacts", uid), {[biz ? "clearedBiz" : "cleared"]: serverTimestamp()}, {merge: true});
        markRead(chat, Date.now());
      }
      after();
    } catch (e) { fail(e); }
  };
  $("wme").onclick = () => run(false); $("wall").onclick = () => run(true); $("wno").onclick = () => $("wipe").hidden = true;
  $("wipe").hidden = false;
}

function hiddenIds() {
  try { return new Set(JSON.parse(localStorage.getItem("hidden-" + auth.currentUser.uid)) ?? []); } catch (e) { return new Set(); }
}

function hideMessage(id, bubble) {
  $("msgmenu").hidden = true;
  try { localStorage.setItem("hidden-" + auth.currentUser.uid, JSON.stringify([...hiddenIds().add(id)])); }
  catch (e) { return alert("This phone could not save that."); }
  players[id]?.pause();
  bubble.remove();
}

function glyph(name) {
  const paths = {
    video: "M3 6h12v12H3ZM15 10l6-3v10l-6-3",
    cart: "M3 4h2l2.4 11h10.2l2-8H6.2M9 20h.01M17 20h.01", gigs: "M4 8h16v11H4ZM9 8V5h6v3M4 13h16", Fashion: "M12 7a2 2 0 1 0-2-2M12 7v2l9 7H3l9-7",
    "Phones & tech": "M8 3h8v18H8ZM11 18h2", Home: "M4 11 12 4l8 7v9H4ZM10 20v-5h4v5", Food: "M7 3v8M4 3v5a3 3 0 0 0 6 0V3M7 11v10M17 21V3c-3 2-4 6-3 10h3",
    Services: "M14 6a4 4 0 0 0 4 6l-8 8-4-4 8-8", Delivery: "M3 6h11v10H3ZM14 10h4l3 3v3h-7M7 19h.01M17 19h.01", Cleaning: "M12 3v7M8 10h8l2 11H6Z",
    Tech: "M4 5h16v11H4ZM2 20h20", Tutoring: "M2 9l10-5 10 5-10 5ZM6 11v5c3 3 9 3 12 0v-5", Events: "M4 6h16v14H4ZM4 10h16M8 3v5M16 3v5",
    phone: "M5 4h4l2 5-2.5 1.500a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2",
    chat: "M21 12a8 8 0 0 1-11.600 7.100L4 20l1-4.600A8 8 0 1 1 21 12Z", people: "M16 19a6 6 0 0 0-12 0M10 5a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7ZM19 7v6M16 10h6",
    spark: "M12 3l2 6 6 3-6 3-2 6-2-6-6-3 6-3Z", deal: "M5 12l4 4 10-10", box: "M4 8l8-4 8 4v8l-8 4-8-4ZM4 8l8 4 8-4M12 12v8"
  };
  const alias = {"📞": "phone", "🤝": "deal", "🙋": "people", "💼": "gigs", "🛍️": "cart", "✨": "spark", "💬": "chat"};
  return `<svg viewBox="0 0 24 24"><path d="${paths[alias[name] ?? name] ?? paths.box}"/></svg>`;
}

function person(av, uid, name, paint) {
  av.dataset.uid = uid; av.dataset.name = name;
  if (paint) card(uid).then(c => { if (c.photo?.startsWith("data:image/")) { av.textContent = ""; el("img", "", "", av).src = c.photo; } });
}
function zoom(src) {
  const box = el("div", "zoom", "", document.body);
  el("img", "", "", box).src = src;
  const save = el("a", "save", "⬇ Save", box);
  save.href = src; save.download = "oya-photo.jpg"; save.onclick = e => e.stopPropagation();
  box.onclick = () => box.remove();
}

function pageTitle(title, sub) { const t = el("div", "ptitle", ""); el("h2", "", title, t); el("p", "", sub, t); }

let dealAlerts = 0;
// swipe a message to reply
let swipe = null;
document.addEventListener("touchstart", e => {
  const bubble = e.target.closest?.("main.chat .msg");
  swipe = bubble && !e.target.closest("button, a") ? {bubble, x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0} : null;
}, {passive: true});
document.addEventListener("touchmove", e => {
  if (!swipe) return;
  const dx = e.touches[0].clientX - swipe.x;
  if (Math.abs(e.touches[0].clientY - swipe.y) > Math.abs(dx)) return;
  swipe.dx = Math.max(0, Math.min(dx, 80));
  swipe.bubble.style.transform = `translateX(${swipe.dx}px)`;
}, {passive: true});
document.addEventListener("touchend", () => {
  if (!swipe) return;
  const {bubble, dx} = swipe;
  swipe = null; bubble.style.transform = "";
  if (dx < 55) return;
  bubble.click();
  if (!$("mreply").hidden) $("mreply").click(); else $("msgmenu").hidden = true;
});

// swipe to go back
let pull = null;
document.addEventListener("touchstart", e => {
  const skip = e.target.closest?.(".tiles, .stories, .recent, .gallery, .chips, .etabs, .media-grid, input, textarea, select, #viewer, #call, #intro");
  pull = skip ? null : {x: e.touches[0].clientX, y: e.touches[0].clientY, onMessage: !!e.target.closest?.("main.chat .msg")};
}, {passive: true});
document.addEventListener("touchend", e => {
  if (!pull) return;
  const dx = e.changedTouches[0].clientX - pull.x, dy = Math.abs(e.changedTouches[0].clientY - pull.y);
  const edge = pull.x < 30 && dx > 70, left = dx < -120 && !pull.onMessage;
  pull = null;
  if (!(edge || left) || dy > 60) return;
  const top = [...document.querySelectorAll(".zoom, .sheet:not([hidden]), #sell:not([hidden])")].pop();
  if (top) return top.classList.contains("zoom") || top.classList.contains("revs") ? top.remove() : void (top.hidden = true);
  if (!$("back").hidden) return $("back").click();
  if (auth.currentUser && !nav.hidden && !nav.querySelector('[data-t="Home"]').classList.contains("on")) home();
});
