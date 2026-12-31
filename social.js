"use strict";

async function markBusiness(other) {
  const me = auth.currentUser.uid, mine = doc(db, "users", me, "contacts", other), flag = {biz: true, at: serverTimestamp()};
  try {
    bizIds.add(other);
    await setDoc(mine, flag, {merge: true});
    await setDoc(doc(db, "users", other, "contacts", me), flag, {merge: true});
  } catch (e) {}
}

function addContact(other) {
  const me = auth.currentUser.uid;
  for (const [a, b] of [[me, other], [other, me]])
    setDoc(doc(db, "users", a, "contacts", b), {at: serverTimestamp()}, {merge: true}).catch(() => {});
}

async function invite() {
  const url = location.origin + location.pathname + "?add=" + auth.currentUser.uid;
  try {
    if (navigator.share) await navigator.share({title: "Oya", text: "Chat with me on Oya", url});
    else { await navigator.clipboard.writeText(url); alert("Invite link copied."); }
  } catch (e) {}
}

function home(tab = "Home") {
  screen("Oya", false);
  [...nav.children].forEach(b => b.className = b.dataset.t === (tab === "Requests" ? "Gigs" : tab) ? "on" : "");
  if (tab !== "Vibes") for (let i = 0; i < 4; i++) el("div", "skel", "");
  if (tab === "Market" || tab === "Gigs") return market(tab === "Gigs");
  if (tab === "Vibes") return statuses();
  if (tab === "Calls") return callLog();
  if (tab === "Requests") return requests();
  if (tab === "Deals") return deals();
  if (tab === "Groups") return groups();
  if (tab === "Home") return dash();
  let rowStops = [];
  $("find").hidden = false; $("find").value = ""; $("find").placeholder = "Search chats";
  stops.push(() => rowStops.forEach(s => s()));
  stops.push(onSnapshot(contactsOf(auth.currentUser.uid), async snap => {
    const v = view;
    const people = await Promise.all(snap.docs.filter(c => tab === "Business" ? isBiz(c) : isMain(c)).map(c => getDoc(doc(db, "users", c.id))));
    if (v !== view) return;
    rowStops.forEach(s => s()); rowStops = [];
    list.replaceChildren();
    const others = people.filter(d => d.id !== auth.currentUser.uid && d.data()?.name);
    const add = el("button", "act", "+ Invite a friend");
    add.style.order = -2000000000; add.onclick = invite;
    const head = el("div", "ptitle", ""); head.style.order = -2147483600;
    el("h2", "", tab, head); el("p", "", tab === "Business" ? "Buyers, sellers and gig enquiries" : "Your personal conversations", head);
    const bar = el("div", "chips", ""); bar.style.order = -2147483000;
    el("button", "chip", "Unread", bar).onclick = e => {
      const only = e.target.classList.toggle("on");
      list.querySelectorAll(".row[data-uid]").forEach(r => r.hidden = only && !unread[r.dataset.uid]);
    };
    el("button", "chip", "Calls" + (missed ? ` (${missed})` : ""), bar).onclick = () => home("Calls");
    const newInGroups = Object.entries(unread).reduce((n, [k, x]) => n + (k.startsWith("g:") ? x : 0), 0);
    el("button", "chip", "Groups" + (newInGroups ? ` (${newInGroups})` : ""), bar).onclick = () => home("Groups");
    el("button", "chip", "My QR code", bar).onclick = showQR;
    
    const business = tab === "Business", waiting = Object.entries(unread).reduce((n, [k, v]) => n + (k.startsWith("biz:") ? v : 0), 0);
    el("button", "chip", business ? "← All chats" : "Business" + (waiting ? ` (${waiting})` : ""), bar).onclick = () => home(business ? "Chats" : "Business");
    add.hidden = business;
    if (business) el("p", "note", "Buyer, seller and gig messages live here.");
    if (!others.length) el("p", "note", "Send a friend your invite link. You will appear in each other's chats.");
    others.forEach(d => {
      const name = d.data().name, row = el("button", "row", "");
      const av = el("span", "av", name[0].toUpperCase(), row);
      person(av, d.id, name);
      const info = el("div", "info", "", row);
      el("b", "", name, info);
      const last = el("div", "", "Tap to chat", info), at = el("small", "", "", row);
      const chat = idWith(d.id) + (business ? "_biz" : "");
      const cleared = snap.docs.find(c => c.id === d.id)?.data()?.[business ? "clearedBiz" : "cleared"]?.toMillis() ?? 0;
      row.onclick = () => openChat(d.id, name, business);
      row.dataset.uid = business ? "biz:" + d.id : d.id;
      el("span", "badge", "", row);
      showBadges();
      card(d.id).then(c => {
        if (c.photo?.startsWith("data:image/")) { av.textContent = ""; el("img", "", "", av).src = c.photo; }
        if (c.about && last.textContent === "Tap to chat") last.textContent = c.about;
        if (!prefs.hideSeen && seenText(c) === "online") av.classList.add("on");
      });
      rowStops.push(onSnapshot(query(messages(chat), orderBy("at", "desc"), limit(1)), async s => {
        const m = s.docs[0] && (await plain(chat, s.docs[0])).data();
        if (!m || (m.at?.toMillis() ?? Date.now()) <= cleared || hiddenIds().has(s.docs[0].id)) return;
        last.textContent = m.audio ? "🎤 Voice note" : m.photo ? "📷 Photo" : m.loc ? "📍 Location" : m.text;
        at.textContent = time(m);
        row.style.order = -Math.floor((m.at?.toMillis() ?? Date.now()) / 1000);
      }, fail));
    });
  }, fail));
}

async function statuses() {
  const v = view, me = auth.currentUser.uid;
  el("p", "note", "Loading…");
  const contacts = (await getDocs(contactsOf(me))).docs.map(d => d.id);
  const all = (await Promise.all([me, ...contacts].map(async id => {
    try {
      const [who, posts, c] = await Promise.all([getDoc(doc(db, "users", id)), getDocs(query(statusOf(id), orderBy("at", "desc"), limit(10))), card(id)]);
      return posts.docs.map(d => ({d, id, photo: c.photo, name: id === me ? "My vibes" : who.data()?.name}));
    } catch (e) { return []; }
  }))).flat();
  if (v !== view) return;
  list.replaceChildren();
  const fresh = all.filter(x => x.name && Date.now() - (x.d.data().at?.toMillis() ?? Date.now()) < 86400000)
    .sort((a, b) => (a.d.data().at?.toMillis() ?? 0) - (b.d.data().at?.toMillis() ?? 0));
  all.filter(x => x.id === me && x.d.data().at && Date.now() - x.d.data().at.toMillis() > 86400000).forEach(x => removeStatus(x.d.ref).catch(() => {}));
  const groups = new Map([[me, []]]);
  fresh.forEach(x => groups.set(x.id, [...(groups.get(x.id) ?? []), x]));
  groups.forEach((items, id) => {
    const latest = items.at(-1), row = el("button", "row", "");
    const av = el("span", latest ? "av ring" : "av", latest ? latest.name[0] : "+", row);
    if (latest?.photo?.startsWith("data:image/")) { av.textContent = ""; el("img", "", "", av).src = latest.photo; }
    if (latest && seen(latest.d.id)) av.classList.add("seen");
    const info = el("div", "info", "", row);
    el("b", "", id === me ? "My vibes" : latest.name, info);
    el("div", "", latest ? time(latest.d.data()) : "Tap to add your vibes", info);
    row.onclick = () => latest ? (av.classList.add("seen"), play(items, 0)) : composer();
  });
  el("button", "act", "+ Add vibes").onclick = composer;
}

function seen(id, mark) {
  try {
    if (mark) localStorage.setItem("seen-" + id, "1");
    return !!localStorage.getItem("seen-" + id);
  } catch (e) { return false; }
}

function closeViewer() { clearTimeout(vtimer); const v = $("vvid"); v.pause(); v.hidden = true; v.onended = null; $("viewer").hidden = true; }

async function playVideo(d, m, bar, next) {
  const v = $("vvid"), token = d.id;
  v.dataset.id = token; v.removeAttribute("src"); v.hidden = false;
  try {
    const snap = await getDocs(collection(d.ref, "parts"));
    if (v.dataset.id !== token || $("viewer").hidden) return;
    const parts = snap.docs.sort((a, b) => a.id - b.id).map(p => p.data().data.toUint8Array());
    URL.revokeObjectURL(v.dataset.url);
    v.src = v.dataset.url = URL.createObjectURL(new Blob(parts, {type: m.video.type}));
    v.onended = next;
    v.onloadedmetadata = () => { if (bar && isFinite(v.duration)) { bar.style.animationDuration = v.duration + "s"; bar.className = "now"; } };
    v.muted = false;
    await v.play().catch(() => { v.muted = true; return v.play(); });
  } catch (e) { if (v.dataset.id === token) $("vtext").textContent = "This video can't play on this phone."; }
}

function play(items, i) {
  clearTimeout(vtimer);
  if (i >= items.length) return closeViewer();
  const {d, id, name} = items[i], m = d.data(), photo = m.photo?.startsWith("data:image/");
  seen(d.id, true);
  $("bars").replaceChildren();
  items.forEach((x, n) => el("i", n < i ? "done" : n === i ? "now" : "", "", $("bars")));
  $("vname").textContent = name + " · " + time(m);
  $("vimg").hidden = !photo;
  if (photo) $("vimg").src = m.photo;
  $("vtext").textContent = m.text;
  $("vremove").hidden = id !== auth.currentUser.uid;
  $("vremove").onclick = () => { closeViewer(); removeStatus(d.ref).then(() => home("Vibes")).catch(fail); };
  $("vbody").onclick = e => play(items, e.clientX < innerWidth / 3 ? Math.max(0, i - 1) : i + 1);
  if (id !== auth.currentUser.uid && !prefs.noViews)
    setDoc(doc(d.ref, "views", auth.currentUser.uid), {name: auth.currentUser.displayName || "Oya user", at: serverTimestamp()}, {merge: true}).catch(() => {});
  vibeSocial(d, id);
  $("vseen").hidden = true;
  if (id === auth.currentUser.uid && !prefs.noViews) {
    const token = d.id;
    $("vseen").dataset.id = token;
    getDocs(collection(d.ref, "views")).then(snap => {
      if ($("vseen").dataset.id !== token) return;
      $("vseen").hidden = false;
      $("vseen").textContent = "👁 " + snap.size + " viewed";
      $("vseen").onclick = () => { clearTimeout(vtimer); alert(snap.docs.map(v => v.data().name + " " + (v.data().react ?? "")).join("\n") || "No views yet."); };
    }).catch(fail);
  }
  $("viewer").hidden = false;
  const film = $("vvid");
  film.pause(); film.hidden = true; film.onended = null; film.dataset.id = "";
  if (m.video) {
    const bar = $("bars").children[i];
    bar.className = "";
    playVideo(d, m, bar, () => play(items, i + 1));
  } else vtimer = setTimeout(() => play(items, i + 1), 5000);
}

function composer() {
  const form = $("story");
  form.hidden = !form.hidden;
}

async function editProfile() {
  const c = await card(auth.currentUser.uid);
  $("profile").reset();
  $("friend").hidden = true;
  $("myav").hidden = !c.photo; if (c.photo) $("myav").src = c.photo;
  $("pdel").hidden = !c.photo;
  $("pname").value = prefs.name ?? auth.currentUser.displayName ?? "";
  for (const [id, key] of Object.entries(fields)) $(id).value = c[key] ?? "";
  $("profile").hidden = false;
}

async function dash() {
  const v = view, me = auth.currentUser.uid, hour = new Date().getHours();
  try {
    const linked2 = (await getDocs(contactsOf(me))).docs, contacts = linked2.map(d => d.id);
    const cuts = Object.fromEntries(linked2.map(d => [d.id, d.data().cleared?.toMillis() ?? 0]));
    const newest = (ref, n) => getDocs(query(ref, orderBy("at", "desc"), limit(n)));
    const people = await Promise.all([me, ...contacts].map(async id => {
      const [u, st, msg] = await Promise.all([getDoc(doc(db, "users", id)),
        newest(statusOf(id), 5).catch(() => ({docs: []})), id === me ? null : newest(messages(idWith(id)), 1)]);
      const name = u.data()?.name, m = msg?.docs[0] ? (await plain(idWith(id), msg.docs[0])).data() : undefined;
      const vibes = st.docs.filter(d => Date.now() - (d.data().at?.toMillis() ?? Date.now()) < 86400000).reverse().map(d => ({d, id, name}));
      return {id, name, m, vibes};
    }));
    const posts = (await newest(collection(db, "listings"), 12)).docs.filter(d => !blocked.has(d.data().seller));
    if (v !== view) return;
    list.replaceChildren();
    const hero = el("div", "hero", "");
    el("small", "", hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening", hero);
    el("h2", "", auth.currentUser.displayName || "Welcome", hero);
    el("p", "", "Connect · Trade · Grow", hero);
    const fresh = freshRequests(posts);
    el("button", "needcard", "Need something? Post a request and get offers →").onclick = () => { home("Requests"); openRequest(); };
    if (fresh) el("button", "newreq", `${fresh} new request${fresh > 1 ? "s" : ""} from others →`).onclick = () => home("Requests");
    const actions = el("div", "actions", "");
    const action = (icon, label, run) => {
      const b = el("button", "", "", actions);
      b.innerHTML = `<span><svg viewBox="0 0 24 24"><path d="${icon}"/></svg></span>`;
      el("small", "", label, b); b.onclick = run;
    };
    action("M16 19a6 6 0 0 0-12 0M10 5a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7ZM19 7v6M16 10h6", "Invite", invite);
    action("M12 5v14M5 12h14", "Add Vibe", composer);
    action("M5 8h14l-1 12H6ZM9 8a3 3 0 0 1 6 0", "Sell", () => { home("Market"); $("sell").hidden = false; });
    action("M4 8h16v11H4ZM9 8V5h6v3M4 13h16", "Post Gig", () => { home("Gigs"); $("sell").hidden = false; });
    action("M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM16 16l5 5", "Request", () => { home("Requests"); openRequest(); });
    const heading = (title, tab) => { const h = el("div", "sect", ""); el("h3", "", title, h); el("button", "", "See all →", h).onclick = () => home(tab); };
    heading("Vibes", "Vibes");
    const stories = el("div", "stories", "");
    for (const p of people.filter(p => p.name && (p.id === me || p.vibes.length))) {
      const fresh = p.vibes.length, add = p.id === me && !fresh, b = el("button", "story", "", stories);
      const av = el("span", add ? "av plus" : "av ring", add ? "+" : p.name[0], b);
      if (!add) card(p.id).then(c => { if (c.photo?.startsWith("data:image/")) { av.textContent = ""; el("img", "", "", av).src = c.photo; } });
      el("small", "", p.id === me ? (add ? "Create" : "You") : p.name, b);
      b.onclick = () => fresh ? play(p.vibes, 0) : composer();
    }
    heading("Recent Chats", "Chats");
    const recent = people.filter(p => p.name && p.m && (p.m.at?.toMillis() ?? Date.now()) > (cuts[p.id] ?? 0)).sort((a, b) => (b.m.at?.toMillis() ?? 0) - (a.m.at?.toMillis() ?? 0)).slice(0, 3);
    if (!recent.length) el("button", "chip", "Invite a friend to start chatting").onclick = invite;
    else {
      const group = el("div", "group", "");
      recent.forEach(p => {
        const row = el("button", "row", "", group);
        person(el("span", "av", p.name[0], row), p.id, p.name, true);
        const info = el("div", "info", "", row);
        el("b", "", p.name, info);
        el("div", "", p.m.audio ? "🎤 Voice note" : p.m.photo ? "📷 Photo" : p.m.loc ? "📍 Location" : p.m.text, info);
        const side = el("div", "side", "", row);
        el("small", "", time(p.m), side);
        row.dataset.uid = p.id; el("span", "badge", "", side);
        row.onclick = () => openChat(p.id, p.name);
      });
      showBadges();
    }
    const calls = (await getDocs(query(collection(db, "users", me, "history"), orderBy("at", "desc"), limit(10))).catch(() => ({docs: []}))).docs.map(d => d.data());
    if (v !== view) return;
    const events = [
      ...calls.filter(m => !m.out && !m.answered).map(m => ({icon: "📞", text: `Missed call from ${m.name}`, m, run: () => home("Calls")})),
      ...people.filter(p => p.id !== me && p.vibes.length).map(p => ({icon: "✨", text: `${p.name} shared a vibe`, m: p.vibes.at(-1).d.data(), run: () => play(p.vibes, 0)})),
      ...posts.filter(d => d.data().seller !== me && d.data().kind !== "request").slice(0, 3).map(d => ({icon: d.data().kind === "gig" ? "💼" : "🛍️", text: `${d.data().name} posted ${d.data().what}`, m: d.data(), run: () => detail(d)}))
    ].sort((a, b) => (b.m.at?.toMillis() ?? 0) - (a.m.at?.toMillis() ?? 0)).slice(0, 5);
    el("h3", "", "Activity");
    if (!events.length) el("p", "note", "Quiet for now. Invite friends to see what they share.");
    events.forEach(x => {
      const row = el("button", "event", "");
      el("span", "", "", row).innerHTML = glyph(x.icon);
      const info = el("div", "cardinfo", "", row);
      el("div", "", x.text, info); el("div", "meta", ago(x.m), info);
      row.onclick = x.run;
    });
    for (const [kind, title, tab] of [["item", "Fresh in Market", "Market"], ["gig", "Latest gigs", "Gigs"]]) {
      el("h3", "", title);
      const grid = el("div", "grid", ""), some = posts.filter(d => (d.data().kind ?? "item") === kind).slice(0, 4);
      if (!some.length) el("button", "chip", "Be the first to post", grid).onclick = () => home(tab);
      some.forEach(d => {
        const m = d.data(), card = el("button", "mini", "", grid);
        if (m.photo?.startsWith("data:image/")) el("img", "", "", card).src = m.photo;
        el("div", "", m.what, card); el("b", "", m.price, card);
        card.onclick = () => detail(d);
      });
    }
  } catch (e) { fail(e); }
}

async function removeStatus(ref) { await wipe(collection(ref, "comments")).catch(() => {}); await wipe(collection(ref, "views")); await wipe(collection(ref, "parts")); await deleteDoc(ref); }

function setUpProfile() { newUser = false; editProfile(); }

function groups() {
  stops.push(onSnapshot(myGroups(), snap => {
    list.replaceChildren();
    pageTitle("Groups", "Chat with several people at once");
    el("button", "act", "+ New group").onclick = async () => {
      try {
        const all = await people();
        $("gpeople").replaceChildren();
        all.forEach(p => { const row = el("label", "pickrow", "", $("gpeople")), box = el("input", "", "", row); box.type = "checkbox"; box.value = p.id; row.append(" " + p.name); });
        if (!all.length) el("p", "", "Invite a friend first.", $("gpeople"));
        $("newgroup").hidden = false;
      } catch (e) { fail(e); }
    };
    if (snap.empty) el("p", "note", "No groups yet.");
    snap.forEach(d => {
      const g = d.data(), row = el("button", "row", "");
      groupFace(row, g, "av");
      const info = el("div", "info", "", row);
      el("b", "", g.name, info);
      const last = el("div", "", g.members.length + " members", info), at = el("small", "", "", row);
      getDocs(query(messages("g:" + d.id), orderBy("at", "desc"), limit(1))).then(s => {
        const m = s.docs[0]?.data();
        if (!m) return;
        last.textContent = m.text || (m.audio ? "🎤 Voice note" : m.photo ? "📷 Photo" : "📍 Location");
        at.textContent = time(m);
      }).catch(() => {});
      row.onclick = () => openGroup(d.id, g);
      row.dataset.uid = "g:" + d.id; el("span", "badge", "", row);
      showBadges();
    });
  }, fail));
}

async function openGroup(gid, g) {
  screen(g.name, true);
  $("callbtn").hidden = $("vidbtn").hidden = true;
  $("send").hidden = !!g.adminsOnly && !isAdmin(g);
  chatId = "g:" + gid;
  const me = auth.currentUser.uid, v = view, id = chatId;
  $("more").onclick = () => groupInfo(gid, g);
  $("title").onclick = () => groupInfo(gid, g);
  const names = Object.fromEntries(await Promise.all(g.members.map(async u => [u, await nameOf(u).catch(() => null)])));
  if (v !== view) return;
  stops.push(onSnapshot(query(messages(id), orderBy("at", "desc"), limit(100)), snap => {
    list.replaceChildren();
    if (g.about) el("div", "day", g.about);
    if (g.adminsOnly && !isAdmin(g)) el("div", "day", "🔒 Only admins can send messages");
    const newest = snap.docs[0]?.data().at?.toMillis();
    if (!document.hidden) { markRead(id, newest ?? Date.now()); unread[id] = 0; showBadges(); }
    [...snap.docs].reverse().filter(d => !blocked.has(d.data().from) && !hiddenIds().has(d.id)).forEach(d => {
      const m = d.data(), mine = m.from === me, b = el("div", mine ? "msg me" : "msg", "");
      if (!mine) el("b", "who3", names[m.from] ?? "Former member", b);
      if (m.forwarded) el("div", "fwd", "↪ Forwarded", b);
      if (m.reply) { const q = el("div", "quote", "", b); el("b", "", m.reply.from === me ? "You" : names[m.reply.from] ?? "Member", q); el("div", "", m.reply.text, q); }
      if (m.loc) place(b, m.loc);
      else if (m.audio?.startsWith("data:audio/")) voice(b, d.id, m);
      else if (m.photo?.startsWith("data:image/")) { const img = el("img", "", "", b); img.src = m.photo; img.alt = "Photo"; img.onclick = e => { e.stopPropagation(); zoom(m.photo); }; }
      else words(b, m.text);
      el("small", "", time(m), b);
      b.onclick = () => {
        $("reacts").replaceChildren();
        $("medit").hidden = true; $("mreply").hidden = !!g.adminsOnly && !isAdmin(g); $("mdel").hidden = !mine && !isAdmin(g);
        $("mreply").onclick = () => {
          $("msgmenu").hidden = true;
          replyTo = {from: m.from, text: (m.text || (m.audio ? "🎤 Voice note" : m.loc ? "📍 Location" : "📷 Photo")).slice(0, 120)};
          $("replytext").textContent = "Replying to " + (names[m.from] ?? "member") + ": " + replyTo.text;
          $("replybar").hidden = false; $("text").focus();
        };
        $("mhide").onclick = () => hideMessage(d.id, b);
        $("mdel").onclick = () => { $("msgmenu").hidden = true; deleteDoc(d.ref).catch(fail); };
        $("mfwd").onclick = () => forward(m);
        $("msgmenu").hidden = false;
      };
    });
    list.scrollTop = list.scrollHeight;
  }, fail));
}
const isAdmin = g => g.owner === auth.currentUser.uid || (g.admins ?? []).includes(auth.currentUser.uid);
function groupFace(box, g, cls) {
  const av = el("span", cls, g.name[0].toUpperCase(), box);
  if (g.photo?.startsWith("data:image/")) { av.textContent = ""; el("img", "", "", av).src = g.photo; }
  return av;
}
async function groupInfo(gid, g) {
  const me = auth.currentUser.uid, owner = g.owner === me, admin = isAdmin(g), ref = doc(db, "groups", gid), box = $("detail");
  const admins = g.admins ?? [], muteKey = "mute-g:" + gid;
  box.replaceChildren(); box.dataset.id = "group-" + gid; box.hidden = false;
  const button = (label, run, into = box) => { const b = el("button", "", label, into); b.onclick = run; return b; };
  const change = (data, local = data) => updateDoc(ref, data).then(() => { Object.assign(g, local); groupInfo(gid, g); }).catch(fail);
  const muted = () => { try { return !!localStorage.getItem(muteKey); } catch (e) { return false; } };
  const hero = el("div", "ghero", "", box);
  button("‹", () => { box.hidden = true; openGroup(gid, g); }, hero).className = "gback";
  const face = groupFace(hero, g, "av gbig");
  if (g.photo) face.onclick = () => zoom(g.photo);
  el("h2", "", g.name, hero); el("small", "", `Group · ${g.members.length} members`, hero);
  el("p", "gabout", g.about || "No description yet", box);
  const tools = el("div", "gtools", "", box);
  button("📍 Location", () => { box.hidden = true; openGroup(gid, g); shareLocation("g:" + gid); }, tools);
  button(muted() ? "🔔 Unmute" : "🔕 Mute", () => { try { muted() ? localStorage.removeItem(muteKey) : localStorage.setItem(muteKey, "1"); } catch (e) {} groupInfo(gid, g); }, tools);
  if (admin) {
    button("📷 Photo", () => {
      const pick = document.createElement("input"); pick.type = "file"; pick.accept = "image/*";
      pick.onchange = async () => { try { const photo = await shrink(pick.files[0], 400, 0.7); change({photo}); } catch (e) { fail(e); } };
      pick.click();
    }, tools);
    button("✎ Name", () => { const name = prompt("Group name", g.name)?.trim().slice(0, 40); if (name) change({name}); }, tools);
    button("📝 About", () => { const about = prompt("Description", g.about ?? "")?.trim().slice(0, 200); if (about !== undefined) change({about}); }, tools);
  }
  if (owner) button(g.adminsOnly ? "💬 Open to all" : "🔒 Admins only", () => change({adminsOnly: !g.adminsOnly}), tools);
  el("b", "gtitle", "Shared photos", box);
  const media = el("div", "media-grid", "", box);
  el("b", "gtitle", `${g.members.length} members · ${1 + admins.length} admin(s)`, box);
  const rows = el("div", "members", "", box);
  button("Leave group", () => confirm("Leave this group?") && updateDoc(ref, {members: arrayRemove(me)}).then(() => { box.hidden = true; home("Groups"); }).catch(fail)).className = "danger";
  try {
    for (const uid of g.members) {
      const row = el("div", "member", "", rows), name = (await nameOf(uid)) ?? "Former member";
      person(el("span", "av", name[0].toUpperCase(), row), uid, name, true);
      const info = el("div", "cardinfo", "", row);
      el("span", "", name + (uid === me ? " (you)" : ""), info);
      if (uid === g.owner || admins.includes(uid)) el("small", "gbadge", uid === g.owner ? "Admin" : "Co-admin", info);
      const acts = el("div", "macts", "", row);
      if (owner && uid !== me) button(admins.includes(uid) ? "Unadmin" : "Make co-admin", () => {
        if (!admins.includes(uid) && admins.length >= 3) return alert("A group can have up to 3 co-admins.");
        change({admins: admins.includes(uid) ? admins.filter(x => x !== uid) : [...admins, uid]});
      }, acts);
      if (admin && uid !== me && uid !== g.owner && (owner || !admins.includes(uid))) button("Remove", () => confirm(`Remove ${name}?`) && change({members: g.members.filter(x => x !== uid)}), acts);
    }
    if (admin && g.members.length < 50) (await people()).filter(p => !g.members.includes(p.id)).forEach(p =>
      button("+ Add " + p.name, () => change({members: [...g.members, p.id]}), rows));
    const recent = await getDocs(query(messages("g:" + gid), orderBy("at", "desc"), limit(60)));
    recent.docs.map(d => d.data().photo).filter(p => p?.startsWith("data:image/")).forEach(src => { const img = el("img", "", "", media); img.src = src; img.onclick = () => zoom(src); });
    if (!media.children.length) el("small", "meta", "No photos yet.", media);
  } catch (e) { fail(e); }
}

function showQR() {
  const draw = () => { $("qrbox").replaceChildren(); new QRCode($("qrbox"), {text: inviteURL(), width: 220, height: 220}); };
  $("qr").hidden = false;
  if (window.QRCode) return draw();
  const script = document.createElement("script");
  script.src = "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js";
  script.onload = draw;
  script.onerror = () => $("qrbox").textContent = "Could not load the QR code. Use Share link.";
  document.head.append(script);
}

async function profile(uid, name) {
  const me = auth.currentUser.uid, own = uid === me, box = $("fmore");
  $("detail").hidden = $("profile").hidden = true;
  box.dataset.uid = uid; box.replaceChildren(); $("friend").hidden = false;
  el("p", "note", "Loading…", box);
  const none = {docs: []};
  try {
    const [c, user, posts, vibes, link] = await Promise.all([card(uid), getDoc(doc(db, "users", uid)),
      getDocs(query(collection(db, "listings"), where("seller", "==", uid), limit(30))),
      getDocs(query(statusOf(uid), orderBy("at", "desc"), limit(10))).catch(() => none),
      own ? null : getDoc(contactRef(me, uid))]);
    let count = c.connections ?? 0;
    if (own) {
      count = (await getDocs(contactsOf(me))).docs.filter(d => connected(d.data())).length;
      if (count !== c.connections) setDoc(cardRef(me), {connections: count}, {merge: true}).catch(() => {});
    }
    if (box.dataset.uid !== uid) return;
    box.replaceChildren();
    name = user.data()?.name ?? name;
    const cover = el("div", "cover", "", box);
    const backdrop = c.cover || c.photo;
    if (backdrop) cover.addEventListener("click", e => { if (!e.target.closest("button")) zoom(backdrop); });
    if (backdrop?.startsWith("data:image/")) el("img", "", "", cover).src = backdrop;
    el("button", "cback", "←", cover).onclick = () => $("friend").hidden = true;
    const face = el("span", "av pav", name[0].toUpperCase(), box);
    if (c.photo?.startsWith("data:image/")) face.onclick = () => zoom(c.photo);
    const vibeList = vibes.docs.filter(d => Date.now() - (d.data().at?.toMillis() ?? Date.now()) < 86400000).reverse().map(d => ({d, id: uid, name}));
    if (vibeList.length) { face.classList.add("ring"); face.onclick = () => play(vibeList, 0); el("button", "chip", "▶ View vibes", box).onclick = () => play(vibeList, 0); }
    if (c.photo?.startsWith("data:image/")) { face.textContent = ""; el("img", "", "", face).src = c.photo; }
    el("h2", "", name, box);
    el("div", "meta", [c.username && "@" + c.username, user.data()?.verified && "✓ Verified email", c.occupation, c.location].filter(Boolean).join(" · "), box);
    if (c.about) el("p", "desc", c.about, box);
    stars(box, uid, own);
    const row = el("div", "pbtns", "", box);
    const action = (label, run, main) => el("button", main ? "main" : "", label, row).onclick = run;
    const share = async () => {
      const url = location.origin + location.pathname + "?p=" + (c.username || uid);
      try {
        if (navigator.share) await navigator.share({title: name + " on Oya", text: `See ${name} on Oya`, url});
        else { await navigator.clipboard.writeText(url); alert("Profile link copied."); }
      } catch (e) {}
    };
    const update = async (mine, theirs) => {
      try {
        await setDoc(contactRef(me, uid), {...mine, at: serverTimestamp()}, {merge: true});
        await setDoc(contactRef(uid, me), {...theirs, at: serverTimestamp()}, {merge: true});
        profile(uid, name);
      } catch (e) { fail(e); }
    };
    const remove = () => update({mine: false, request: false, accepted: false, requested: false}, {request: false, accepted: false});
    if (c.shop) action("Store", () => { $("friend").hidden = true; storefront(uid); });
    if (own) { action("My deals" + (dealAlerts ? ` (${dealAlerts})` : ""), () => { $("friend").hidden = true; home("Deals"); }); action("Edit profile", editProfile, true); action("Share profile", share); }
    else {
      const k = link.data() ?? {};
      if (connected(k)) action("✓ Connected", () => confirm("Remove this connection?") && remove());
      else if (k.request) { action("Accept request", () => update({mine: true}, {accepted: true}), true); action("Decline", remove); }
      else if (k.mine && k.requested) action("Requested", () => confirm("Cancel your request?") && remove());
      else action("Add Connection", () => update({mine: true, requested: true, personal: true}, {request: true}), true);
      action("Message", () => !connected(k) && posts.size ? markBusiness(uid).then(() => openChat(uid, name, true)) : openChat(uid, name));
      action("Share", share);
    }
    const stats = el("div", "stats", "", box);
    for (const [n, label] of [[posts.size + vibeList.length, "Posts"], ...(own ? [[count, "Connections"]] : [])]) { const cell = el("div", "", "", stats); el("b", "", String(n), cell); el("small", "", label, cell); if (own && label === "Connections") cell.onclick = () => connections(); }
    const connections = async () => {
      body.replaceChildren();
      [...tabs.children].forEach(t => t.className = "");
      const docs = (await getDocs(contactsOf(me))).docs.filter(d => isMain(d));
      const people = (await Promise.all(docs.map(async d => ({id: d.id, on: connected(d.data()), name: await nameOf(d.id)})))).filter(p => p.name);
      for (const [title, on] of [["Your connections", true], ["People you may know from your chats", false]]) {
        el("b", "", title, body);
        const group = people.filter(p => p.on === on);
        if (!group.length) el("p", "note", "None yet.", body);
        group.forEach(p => { const b = el("button", "chip", p.name, body); b.type = "button"; b.onclick = () => profile(p.id, p.name); });
      }
    };
    const tabs = el("div", "tabs", "", box), body = el("div", "pbody", "", box);
    const fresh = vibes.docs.filter(d => Date.now() - (d.data().at?.toMillis() ?? Date.now()) < 86400000);
    const show = tab => {
      [...tabs.children].forEach(t => t.className = t.textContent === tab ? "on" : "");
      body.replaceChildren();
      const blank = text => el("p", "note", text, body);
      if (tab === "About") {
        const rows = [["Bio", c.about], ["Occupation", c.occupation], ["Location", c.location], ["Skills", c.skills], ["Interests", c.interests]].filter(r => r[1]);
        if (!rows.length) return blank(own ? "Add your details with Edit profile." : "No details shared.");
        rows.forEach(([label, value]) => { const item = el("div", "about", "", body); el("small", "", label, item); el("div", "", value, item); });
        return;
      }
      const items = tab === "Posts" ? fresh : posts.docs.filter(d => (d.data().kind ?? "item") === (tab === "Gigs" ? "gig" : "item"));
      if (!items.length) return blank(tab === "Posts" ? "No posts in the last 24 hours." : tab === "Gigs" ? "No gigs yet." : "No products yet.");
      const grid = el("div", "grid", "", body);
      items.forEach(d => {
        const m = d.data(), tile = el("button", "mini", "", grid);
        tile.type = "button";
        if (m.photo?.startsWith("data:image/")) el("img", "", "", tile).src = m.photo;
        el("div", "", m.what ?? (m.video ? "🎬 Video " + m.text : m.text), tile);
        if (m.price) { el("div", "price", m.price, tile); tile.onclick = () => { $("friend").hidden = true; detail(d); }; }
        else tile.onclick = () => play(vibeList, Math.max(0, vibeList.findIndex(x => x.d.id === d.id)));
      });
    };
    for (const t of ["Posts", "Market", "Gigs", "About"]) el("button", "", t, tabs).onclick = () => show(t);
    show("Market");
    if (!own) {
      const safety = el("div", "pbtns", "", box);
      const isBlocked = blocked.has(uid), ref = doc(db, "users", me, "blocked", uid);
      el("button", "", isBlocked ? "Unblock" : "Block", safety).onclick = () => (isBlocked ? deleteDoc(ref) : setDoc(ref, {at: serverTimestamp()})).then(() => profile(uid, name)).catch(fail);
      el("button", "", "Report", safety).onclick = () => report(uid, "");
    }
  } catch (e) { box.replaceChildren(); el("p", "note", "Could not load this profile.", box); el("button", "chip", "Back", box).onclick = () => $("friend").hidden = true; }
}

function introSeen() { try { return !!localStorage.getItem("seenIntro2"); } catch (e) { return false; } }

function openIntro() {
  const inside = !!auth.currentUser;
  $("intrologo").innerHTML = LOGO + "Oya";
  $("introstart").textContent = $("introend").textContent = inside ? "Open Oya" : "Get Started";
  $("introin").hidden = true; $("introskip").textContent = inside ? "Close" : "Sign in";
  $("profile").hidden = true; $("intro").hidden = false; $("intro").scrollTop = 0;
}

function closeIntro(field) {
  try { localStorage.setItem("seenIntro2", "1"); } catch (e) {}
  $("intro").hidden = true;
  if (field && !auth.currentUser) $(field).focus();
}

async function squarePhoto(file) {
  const img = await createImageBitmap(file), side = Math.min(img.width, img.height), c = document.createElement("canvas");
  c.width = c.height = Math.min(640, side);
  c.getContext("2d").drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.85);
}

function vibeSocial(d, owner) {
  const me = auth.currentUser.uid, bar = $("vsocial"), toggle = $("vmore");
  bar.replaceChildren(); bar.hidden = true;
  toggle.hidden = owner === me;
  if (owner === me) return;
  const about = d.data().text ? ` “${d.data().text.slice(0, 60)}”` : "";
  const tell = text => send({text}, idWith(owner));
  const react = face => setDoc(doc(d.ref, "views", me), {name: auth.currentUser.displayName || "Oya user", react: face, at: serverTimestamp()}, {merge: true})
    .then(() => tell(`${face} Reacted to your vibe${about}`)).then(() => bar.hidden = true).catch(fail);
  toggle.onclick = () => { clearTimeout(vtimer); $("vvid").pause(); bar.hidden = !bar.hidden; };
  const faces = el("div", "vfaces", "", bar);
  for (const face of ["❤️", "🔥", "😂", "😮", "👍"]) el("button", "", face, faces).onclick = () => react(face);
  el("button", "", "＋", faces).onclick = () => pickEmoji(react);
  const row = el("div", "vreply", "", bar), input = el("input", "", "", row);
  input.placeholder = "Reply in chat"; input.maxLength = 300;
  el("button", "", "Send", row).onclick = async () => {
    const text = input.value.trim();
    if (!text) return;
    input.value = "";
    await tell(`💬 Replied to your vibe${about}: ${text}`);
    bar.hidden = true;
  };
}
async function openComments(d, owner) {
  const me = auth.currentUser.uid, ref = collection(d.ref, "comments");
  const load = async () => {
    const docs = (await getDocs(query(ref, orderBy("at"), limit(50)))).docs;
    $("clist").replaceChildren();
    if (!docs.length) el("p", "meta", "No comments yet.", $("clist"));
    docs.forEach(c => {
      const x = c.data(), row = el("div", "about", "", $("clist"));
      el("b", "", x.name, row); el("div", "", x.text, row);
      if (x.from === me || owner === me) el("button", "rate", "Delete", row).onclick = () => deleteDoc(c.ref).then(load).catch(fail);
    });
  };
  $("ctext").value = ""; $("comments").hidden = false;
  $("cclose").onclick = () => { $("comments").hidden = true; closeViewer(); };
  $("csend").onclick = async () => {
    const text = $("ctext").value.trim();
    if (!text) return;
    try { await addDoc(ref, {from: me, name: auth.currentUser.displayName || "Oya user", text, at: serverTimestamp()}); $("ctext").value = ""; await load(); }
    catch (e) { fail(e); }
  };
  try { await load(); } catch (e) { fail(e); }
}
