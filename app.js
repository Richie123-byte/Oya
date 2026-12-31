"use strict";


const app = initializeApp({
  apiKey: "AIzaSyDNmHnrQUAIWYWRwK7cVveuEFn26aeQjYE",
  authDomain: "oyaa-e867e.firebaseapp.com",
  projectId: "oyaa-e867e",
  storageBucket: "oyaa-e867e.firebasestorage.app",
  messagingSenderId: "858836249844",
  appId: "1:858836249844:web:6bf85643ddd50e1e2642a1"
});
try {
  initializeAppCheck(app, {provider: new ReCaptchaEnterpriseProvider("6LeMRlIuAAAAAIvU7CkpfB8CZqC5Unw27sIzE_6k"), isTokenAutoRefreshEnabled: true});
} catch (e) { console.warn("App Check did not start", e); }
const auth = getAuth(app), db = getFirestore(app);
const $ = id => document.getElementById(id);
const list = $("list"), nav = document.querySelector("nav");
let stops = [], chatId, rec;
const fail = e => alert({"permission-denied": "You don't have permission to do that.", unavailable: "You're offline. Check your connection and try again.",
  "resource-exhausted": "Oya is very busy today. Please try again later."}[e.code] ?? "Something went wrong: " + (e.code || e.message));
const messages = id => id?.startsWith("g:") ? collection(db, "groups", id.slice(2), "messages") : collection(db, "chats", id, "messages");
const idWith = uid => [auth.currentUser.uid, uid].sort().join("_");
const time = m => (m.at?.toDate() ?? new Date()).toLocaleTimeString([], {hour:"2-digit", minute:"2-digit"});

$("auth").onsubmit = async e => {
  e.preventDefault();
  $("err").textContent = "";
  const email = $("email").value, pass = $("pass").value, name = $("name").value.trim();
  try {
    if (e.submitter.name === "up") {
      if (!name) return $("err").textContent = "Enter your name.";
      if (pass.length < 8) return $("err").textContent = "Use a password of at least 8 characters.";
      const {user} = await createUserWithEmailAndPassword(auth, email, pass);
      await updateProfile(user, {displayName: name});
      await setDoc(doc(db, "users", user.uid), {name});
      sendEmailVerification(user).catch(() => {});
      $("welcome").hidden = false;
      if (list.className !== "chat") home();
    } else await signInWithEmailAndPassword(auth, email, pass);
  } catch (x) { $("err").textContent = "Could not continue: " + x.code; }
};

$("forgot").onclick = async () => {
  const email = $("email").value.trim();
  if (!email) return $("err").textContent = "Type your email first, then tap Forgot password.";
  try {
    await sendPasswordResetEmail(auth, email);
    $("err").textContent = "If that email has an account, a reset link is on its way. Check spam too.";
  } catch (x) { $("err").textContent = "Could not send: " + x.code; }
};

const inApp = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const linked = /[?&](add|item|u|p|shop)=/.test(location.search);
let firstLoad = true;
let shared = new URLSearchParams(location.search).get("item");
let view = 0, invited = new URLSearchParams(location.search).get("add");
const contactsOf = uid => collection(db, "users", uid, "contacts");
const isBiz = c => !!c.data()?.biz;
const isMain = c => !c.data()?.biz || !!(c.data()?.mine || c.data()?.personal);

const accept = uid => setDoc(doc(db, "users", auth.currentUser.uid, "contacts", uid), {mine: true, at: serverTimestamp()}, {merge: true}).catch(fail);

onAuthStateChanged(auth, user => {
  $("auth").hidden = !!user;
  $("splash").hidden = true;
  if (user && (inApp || linked || !firstLoad)) $("intro").hidden = true; else openIntro();
  firstLoad = false;
  myKey = null; keys.clear(); $("lock").hidden = true;
  stopRinging?.(); stopRinging = null; endCall();
  stopBlocked?.(); stopBlocked = null; blocked = new Set();
  stopPrefs?.(); stopPrefs = null; prefs = {};
  stopContacts?.(); stopContacts = null;
  Object.values(watchers).forEach(stop => stop()); watchers = {}; unread = {}; missed = 0; showBadges();
  if (user) {
    keyReady = setupKeys(user.uid);
    listenForCalls(user);
    watchUnread(user.uid);
    markStatus(user).catch(() => {});
    $("admin").hidden = true;
    getDoc(doc(db, "admins", user.uid)).then(d => $("admin").hidden = !d.exists()).catch(() => {});
    stopPrefs = onSnapshot(doc(db, "users", user.uid), d => {
      const started = !prefs.name;
      prefs = d.data() ?? {};
      if (started) beat();
      if (prefs.photo || prefs.about) saveCard({photo: prefs.photo ?? "", about: prefs.about ?? ""}).catch(fail);
    }, fail);
    stopBlocked = onSnapshot(collection(db, "users", user.uid, "blocked"), s => blocked = new Set(s.docs.map(d => d.id)), fail);
  }
  list.hidden = $("out").hidden = !user;
  if (user) {
    setDoc(doc(db, "users", user.uid), {name: user.displayName || user.email.split("@")[0]}, {merge: true}).catch(fail);
    home();
    const store = new URLSearchParams(location.search).get("shop");
    if (store) {
      history.replaceState(null, "", location.pathname);
      getDoc(doc(db, "usernames", store)).then(d => d.data()?.uid ?? store).catch(() => store).then(storefront);
    }
    const wanted = new URLSearchParams(location.search).get("p");
    if (wanted) {
      history.replaceState(null, "", location.pathname);
      getDoc(doc(db, "usernames", wanted)).then(d => d.data()?.uid ?? wanted).catch(() => wanted).then(id => profile(id, "Oya user"));
    }
    if (shared) {
      const id = shared; shared = null;
      history.replaceState(null, "", location.pathname);
      getDoc(doc(db, "listings", id)).then(d => d.exists() ? detail(d) : alert("That post is no longer available.")).catch(fail);
    }
    if (invited && invited !== user.uid) {
      const id = invited; invited = null;
      history.replaceState(null, "", location.pathname);
      getDoc(doc(db, "users", id)).then(d => { if (d.data()?.name) { accept(id); openChat(id, d.data().name); } }).catch(fail);
    }
  }
  else { clear(); nav.hidden = $("send").hidden = $("back").hidden = $("callbtn").hidden = $("more").hidden = $("vidbtn").hidden = $("prof").hidden = $("bell").hidden = $("welcome").hidden = true; $("title").textContent = "Oya"; }
});

const states = ["Abia","Adamawa","Akwa Ibom","Anambra","Bauchi","Bayelsa","Benue","Borno","Cross River","Delta","Ebonyi","Edo","Ekiti","Enugu","FCT Abuja","Gombe","Imo","Jigawa","Kaduna","Kano","Katsina","Kebbi","Kogi","Kwara","Lagos","Nasarawa","Niger","Ogun","Ondo","Osun","Oyo","Plateau","Rivers","Sokoto","Taraba","Yobe","Zamfara","Outside Nigeria"];
$("region").append(new Option("Choose state", ""), ...states.map(x => new Option(x)));
const statusName = (status, gig) => ({available: gig ? "Open" : "Available", reserved: gig ? "In talks" : "Reserved", sold: gig ? "Filled" : "Sold"})[status ?? "available"];
$("sell").onsubmit = async e => {
  e.preventDefault();
  const form = $("sell"), button = e.submitter, kind = form.dataset.kind, id = form.dataset.edit;
  const files = kind === "item" ? [...picked] : [];
  button.disabled = true; button.textContent = "Publishing…";
  try {
    if (!await emailOk()) { button.disabled = false; button.textContent = "Post"; return; }
    await setDoc(doc(db, "users", auth.currentUser.uid), {seller: true}, {merge: true});
    const city = $("where").value.trim(), state = $("region").value;
    const data = {cat: $("cat").value, what: $("what").value.trim(), price: $("price").value.trim(), desc: $("desc").value.trim(), state, city, where: city + ", " + state};
    if (files.length) { data.photo = await shrink(files[0], 360, 0.6); data.count = files.length; }
    let ref;
    if (id) { ref = doc(db, "listings", id); await updateDoc(ref, data); }
    else ref = await addDoc(collection(db, "listings"), {photo: "", count: 0, ...data, kind, status: "available",
      seller: auth.currentUser.uid, name: auth.currentUser.displayName || "Seller", at: serverTimestamp()});
    if (files.length) {
      await wipe(collection(ref, "photos"));
      for (const [n, file] of files.entries()) await setDoc(doc(ref, "photos", String(n)), {data: await shrink(file, 900, 0.65)});
    }
    form.reset(); form.hidden = true; delete form.dataset.edit;
  } catch (x) { fail(x); }
  button.disabled = false; button.textContent = "Post";
};

const statusOf = uid => collection(db, "users", uid, "status");

let vtimer;
$("vclose").onclick = closeViewer;

$("story").onsubmit = async e => {
  e.preventDefault();
  const button = e.submitter, text = $("saytext").value.trim(), file = $("saypic").files[0];
  if (!text && !file) return;
  button.disabled = true;
  try {
    const me = auth.currentUser.uid;
    const video = file?.type.startsWith("video/");
    if (video && file.size > 12e6) { button.disabled = false; return alert("That video is over 12 MB. Trim it shorter in your Photos app and try again."); }
    const post = {text, photo: file && !video ? await shrink(file, 1280, 0.7) : "", at: serverTimestamp()};
    if (!video) await addDoc(statusOf(me), post);
    else {
      button.textContent = "Uploading video…";
      const ref = doc(statusOf(me)), bytes = new Uint8Array(await file.arrayBuffer()), size = 900000;
      const parts = Math.ceil(bytes.length / size);
      for (let n = 0; n < parts; n++) button.textContent = `Uploading video ${Math.round(n / parts * 100)}%`, await setDoc(doc(ref, "parts", String(n)), {data: Bytes.fromUint8Array(bytes.slice(n * size, (n + 1) * size))});
      await setDoc(ref, {...post, video: {type: file.type, parts}});
      button.textContent = "Post vibes";
    }
    $("story").reset(); home("Vibes");
  } catch (x) { fail(x); }
  button.disabled = false;
};

$("find").oninput = search;
const fields = {pabout: "about", pjob: "occupation", ploc: "location", pskills: "skills", plikes: "interests", puser: "username", pshop: "shop", pshopabout: "shopAbout", pshophours: "shopHours"};
$("prof").onclick = invite;
$("pclose").onclick = () => $("profile").hidden = true;
$("profile").onsubmit = async e => {
  e.preventDefault();
  const me = auth.currentUser.uid, name = $("pname").value.trim(), file = $("ppic").files[0], cover = $("pcover").files[0];
  if (!name) return;
  try {
    const data = {};
    for (const [id, key] of Object.entries(fields)) data[key] = $(id).value.trim();
    data.username = data.username.toLowerCase().replace(/^@/, "");
    const old = (await card(me)).username ?? "";
    if (data.username !== old) {
      if (data.username && !/^[a-z0-9_]{3,20}$/.test(data.username)) return alert("Usernames are 3 to 20 letters, numbers or underscores.");
      if (data.username) {
        try { await setDoc(doc(db, "usernames", data.username), {uid: me}); }
        catch (x) { return alert("That username is taken, or the new Firebase rule is not published yet."); }
      }
      if (old) await deleteDoc(doc(db, "usernames", old)).catch(() => {});
    }
    if (file) data.photo = await squarePhoto(file);
    if (cover) data.cover = await shrink(cover, 900, 0.65);
    await updateProfile(auth.currentUser, {displayName: name});
    await saveCard(data);
    await setDoc(doc(db, "users", me), {name}, {merge: true});
    $("profile").reset(); $("profile").hidden = true;
    profile(me, name);
  } catch (x) { fail(x); }
};

const metaRef = (chat, uid) => doc(db, "chats", chat, "meta", uid);
let typedAt = 0;

$("text").addEventListener("input", () => {
  if (chatId.startsWith("g:") || Date.now() - typedAt < 3000) return;
  typedAt = Date.now();
  setDoc(metaRef(chatId, auth.currentUser.uid), {typing: serverTimestamp()}, {merge: true}).catch(() => {});
});

const players = {}, plainOk = new Set();
let replyTo = null;
let myKey = null, keyReady = Promise.resolve(), stored;
const keys = new Map(), curve = {name: "ECDH", namedCurve: "P-256"};
const keyRef = uid => doc(db, "users", uid, "private", "key");
$("e2ebtn").onclick = async () => {
  const error = await setupKeys(auth.currentUser.uid, true);
  if (error) return alert(error === "permission-denied" ? "Publish the latest Firebase rules, then try again." : "Could not open encryption: " + error);
  if (myKey && $("lock").hidden) alert("Encryption is already set up on this phone.");
  else $("profile").hidden = true;
}
$("llater").onclick = () => $("lock").hidden = true;
$("lfresh").onclick = () => { if (confirm("Old encrypted messages will become unreadable. Continue?")) { stored = null; askPassword(); } };
$("lock").onsubmit = async e => {
  e.preventDefault();
  const uid = auth.currentUser.uid, password = $("lpass").value, button = e.submitter;
  button.disabled = true;
  try {
    if (stored) {
      const raw = await crypto.subtle.decrypt({name: "AES-GCM", iv: stored.iv.toUint8Array()}, await passKey(password, stored.salt.toUint8Array()), stored.data.toUint8Array());
      await keep(uid, JSON.parse(new TextDecoder().decode(raw)), stored.x);
    } else {
      const pair = await crypto.subtle.generateKey(curve, true, ["deriveKey"]);
      const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey), pub = await crypto.subtle.exportKey("jwk", pair.publicKey);
      const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
      const data = await crypto.subtle.encrypt({name: "AES-GCM", iv}, await passKey(password, salt), new TextEncoder().encode(JSON.stringify(jwk)));
      await setDoc(keyRef(uid), {salt: Bytes.fromUint8Array(salt), iv: Bytes.fromUint8Array(iv), data: Bytes.fromUint8Array(new Uint8Array(data)), x: pub.x});
      await setDoc(doc(db, "users", uid), {pub}, {merge: true});
      await keep(uid, jwk, pub.x);
    }
    $("lock").hidden = true; home("Chats");
  } catch (x) { alert(x.name === "OperationError" ? "Wrong recovery password." : "Could not set up encryption: " + (x.code || x.message)); }
  button.disabled = false;
};
$("replyx").onclick = () => { replyTo = null; $("replybar").hidden = true; };

let call = null, stopRinging = null;

const gathered = pc => new Promise(done => {
  if (pc.iceGatheringState === "complete") return done();
  pc.addEventListener("icegatheringstatechange", () => pc.iceGatheringState === "complete" && done());
  setTimeout(done, 3000);
});

$("answer").onclick = async () => {
  const c = call;
  stopRing();
  $("answer").hidden = true; $("state").textContent = "Connecting…";
  try {
    await connect(c);
    await c.pc.setRemoteDescription({type: "offer", sdp: c.offer});
    await c.pc.setLocalDescription(await c.pc.createAnswer());
    await gathered(c.pc);
    if (c === call) {
      await updateDoc(c.ref, {answer: c.pc.localDescription.sdp});
      updateDoc(logRef(auth.currentUser.uid, c.ref.id), {answered: true}).catch(() => {});
    }
  } catch (e) { callFailed(c, e); }
};
$("hang").onclick = () => endCall();

let blocked = new Set(), stopBlocked = null;
$("closemenu").onclick = () => $("menu").hidden = true;
$("delno").onclick = () => $("del").hidden = true;

$("del").onsubmit = async e => {
  e.preventDefault();
  const user = auth.currentUser, me = user.uid, button = e.submitter;
  button.disabled = true;
  try {
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, $("delpass").value));
    for (const d of (await getDocs(query(collection(db, "listings"), where("seller", "==", me)))).docs) await removeListing(d.ref);
    const ids = new Set([...(await getDocs(contactsOf(me))).docs.map(d => d.id), ...blocked]);
    for (const id of ids) for (const chat of [idWith(id), idWith(id) + "_biz"]) await wipe(query(messages(chat), where("from", "==", me)));
    for (const id of ids) await deleteDoc(doc(db, "users", id, "ratings", me)).catch(() => {});
    for (const d of (await getDocs(statusOf(me))).docs) await removeStatus(d.ref);
    const handle = (await card(me)).username;
    if (handle) await deleteDoc(doc(db, "usernames", handle)).catch(() => {});
    await deleteDoc(doc(db, "users", me, "card", "info"));
    for (const g of (await getDocs(myGroups())).docs) {
      await wipe(query(messages("g:" + g.id), where("from", "==", me)));
      await updateDoc(g.ref, {members: arrayRemove(me)});
    }
    await deleteDoc(keyRef(me));
    await wipe(contactsOf(me));
    await wipe(collection(db, "users", me, "history"));
    await wipe(collection(db, "users", me, "blocked"));
    await setDoc(doc(db, "users", me), {deleted: true});
    await deleteUser(user);
    $("del").reset();
    alert("Account deleted.");
  } catch (x) { fail(x); }
  button.disabled = false;
};

$("cam").onclick = () => $("pic").click();
$("pic").onchange = async () => {
  const file = $("pic").files[0], id = chatId;
  $("pic").value = "";
  if (!file) return;
  try {
    const photo = await shrink(file);
    if (photo.length > 900000) return alert("That photo is too large.");
    send({photo}, id);
  } catch (e) { alert("Could not open that photo."); }
};

let prefs = {}, stopPrefs = null;
const cardRef = id => doc(db, "users", id, "card", "info");
const card = id => getDoc(cardRef(id)).then(d => d.data() ?? {}).catch(() => ({}));

$("popen").onclick = () => {
  $("profile").hidden = true; $("privacy").hidden = false;
  $("pstatus").checked = !prefs.statusOff; $("pphoto").checked = !!prefs.cardPrivate; $("pviews").checked = !prefs.noViews; $("preads").checked = !prefs.noReads; $("pmsg").checked = !!prefs.msgOnly; $("pseen").checked = !prefs.hideSeen;
  $("blist").replaceChildren();
  if (!blocked.size) el("p", "", "Nobody", $("blist"));
  blocked.forEach(async id => {
    const name = (await getDoc(doc(db, "users", id))).data()?.name ?? "Deleted user";
    const b = el("button", "", "Unblock " + name, $("blist"));
    b.type = "button";
    b.onclick = () => deleteDoc(doc(db, "users", auth.currentUser.uid, "blocked", id)).then(() => b.remove()).catch(fail);
  });
};
$("pvclose").onclick = () => $("privacy").hidden = true;
$("pvdel").onclick = () => { $("privacy").hidden = true; $("del").hidden = false; };
$("privacy").onsubmit = async e => {
  e.preventDefault();
  try {
    await setDoc(doc(db, "users", auth.currentUser.uid),
      {statusOff: !$("pstatus").checked, cardPrivate: $("pphoto").checked, noViews: !$("pviews").checked, noReads: !$("preads").checked, msgOnly: $("pmsg").checked, hideSeen: !$("pseen").checked}, {merge: true});
    if (!$("pseen").checked) await setDoc(cardRef(auth.currentUser.uid), {seen: deleteField(), online: deleteField()}, {merge: true});
    $("privacy").hidden = true;
  } catch (x) { fail(x); }
};

let savedTheme = "dark";
try { savedTheme = localStorage.getItem("theme2") || "dark"; } catch (e) {}
setTheme(savedTheme);
$("theme").onclick = () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");

const ICONS = {
  flip: "M4 12a8 8 0 0 1 14-5l2 2V4M20 12a8 8 0 0 1-14 5l-2-2v5",
  bell: "M6 16v-5a6 6 0 0 1 12 0v5l2 2H4ZM10 21h4",
  back: "M19 12H5M11 6l-6 6 6 6", more: "M12 5h.01M12 12h.01M12 19h.01",
  prof: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM4 21a8 8 0 0 1 16 0", callbtn: "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2",
  vidbtn: "M3 6h12v12H3ZM15 10l6-3v10l-6-3", cam: "M12 5v14M5 12h14",
  mic: "M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5 11a7 7 0 0 0 14 0M12 18v3", send: "M4 12 20 4l-6 16-3-7Z", stop: "M7 7h10v10H7Z"
};
const svg = k => `<svg viewBox="0 0 24 24"><path d="${ICONS[k]}"/></svg>`;
for (const id of ["back", "more", "bell", "prof", "callbtn", "vidbtn", "cam"]) $(id).innerHTML = svg(id);
$("prof").innerHTML = `<svg viewBox="0 0 24 24"><path d="M16 19a6 6 0 0 0-12 0M10 5a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7ZM19 7v6M16 10h6"/></svg>`;
$("emo").innerHTML = `<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM8 14s1.500 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/></svg>`;
setGo("mic");

const logRef = (uid, id) => doc(db, "users", uid, "history", id);

let asks = 0, bizIds = new Set(), missed = 0, unread = {}, watchers = {}, stopContacts = null;
const ringURL = tone([[880, 0], [660, 0.25], [880, 0.5]], 2), pingURL = tone([[1040, 0]], 0.25), quietURL = tone([], 1);
const ringSound = new Audio(), ping = new Audio();
ringSound.loop = true;
let unlocked = false;
document.addEventListener("click", () => {
  if (unlocked) return;
  unlocked = true;
  for (const a of [ringSound, ping]) { a.src = quietURL; a.play().then(() => { if (a.src === quietURL) a.pause(); }).catch(() => unlocked = false); }
}, true);

const beat = (online = true) => {
  if (!auth.currentUser || !prefs.name || prefs.hideSeen) return Promise.resolve();
  return setDoc(cardRef(auth.currentUser.uid), {online, seen: serverTimestamp()}, {merge: true}).catch(() => {});
};
setInterval(() => { if (!document.hidden) beat(); }, 60000);
document.addEventListener("visibilitychange", () => beat(!document.hidden));

let newUser = false;

const myGroups = () => query(collection(db, "groups"), where("members", "array-contains", auth.currentUser.uid));
const nameOf = async id => (await getDoc(doc(db, "users", id))).data()?.name;

$("gclose").onclick = () => $("newgroup").hidden = true;
$("newgroup").onsubmit = async e => {
  e.preventDefault();
  const me = auth.currentUser.uid, name = $("gname").value.trim();
  const members = [me, ...[...$("gpeople").querySelectorAll("input:checked")].map(b => b.value)];
  if (!name || members.length < 2) return alert("Name the group and choose at least one friend.");
  try {
    await setDoc(doc(collection(db, "groups")), {name, owner: me, members, at: serverTimestamp()});
    $("newgroup").reset(); $("newgroup").hidden = true;
  } catch (x) { fail(x); }
};

$("pclose2").onclick = () => $("pick").hidden = true;

const inviteURL = () => location.origin + location.pathname + "?add=" + auth.currentUser.uid;
$("qclose").onclick = () => $("qr").hidden = true;
$("qshare").onclick = invite;

$("pdel").onclick = async () => {
  if (!confirm("Remove your profile photo?")) return;
  const me = auth.currentUser.uid, gone = {photo: deleteField()};
  try {
    await setDoc(cardRef(me), gone, {merge: true});
    await setDoc(doc(db, "users", me), gone, {merge: true});
    $("myav").hidden = $("pdel").hidden = true; $("ppic").value = "";
  } catch (e) { fail(e); }
};

const emojiRange = (a, b) => Array.from({length: b - a + 1}, (_, i) => String.fromCodePoint(a + i)).filter(c => /\p{Emoji_Presentation}/u.test(c));
const sets = {
  "😀": [...emojiRange(0x1F600, 0x1F644), ...emojiRange(0x1F910, 0x1F92F), ...emojiRange(0x1F970, 0x1F97A), ...emojiRange(0x1F645, 0x1F64F)],
  "👍": [...emojiRange(0x1F440, 0x1F487), ...emojiRange(0x1F918, 0x1F91F), ...emojiRange(0x1FAF0, 0x1FAF8), "✌️", "✊", "✋", "💪"],
  "❤️": ["❤️", ...emojiRange(0x1F493, 0x1F49F), "🧡", "🤍", "🤎", "🖤", "✨", "⭐", "🔥", "💯", ...emojiRange(0x1F380, 0x1F393)],
  "🐶": [...emojiRange(0x1F400, 0x1F43E), ...emojiRange(0x1F980, 0x1F9AE), ...emojiRange(0x1F330, 0x1F344)],
  "🍔": [...emojiRange(0x1F345, 0x1F37F), ...emojiRange(0x1F950, 0x1F96F)],
  "⚽": ["⚽", "⚾", ...emojiRange(0x1F3A0, 0x1F3CF), ...emojiRange(0x1F94A, 0x1F94F)],
  "🚗": [...emojiRange(0x1F680, 0x1F6C5), ...emojiRange(0x1F3E0, 0x1F3F0), ...emojiRange(0x1F300, 0x1F320)],
  "💡": [...emojiRange(0x1F4AB, 0x1F4FF), ...emojiRange(0x1F500, 0x1F53D)],
  "🏳️": "🇳🇬 🇬🇭 🇰🇪 🇿🇦 🇪🇬 🇪🇹 🇨🇲 🇸🇳 🇨🇮 🇹🇿 🇺🇬 🇷🇼 🇿🇲 🇿🇼 🇲🇦 🇬🇧 🇺🇸 🇨🇦 🇫🇷 🇩🇪 🇮🇹 🇪🇸 🇵🇹 🇧🇷 🇨🇳 🇮🇳 🇯🇵 🇦🇪 🇸🇦".split(" ")
};
$("emo").onclick = () => {
  $("emojis").hidden = !$("emojis").hidden;
  if (!$("emojis").hidden) { $("text").blur(); emojiPanel("😀"); }
};
$("text").addEventListener("focus", () => $("emojis").hidden = true);

document.addEventListener("visibilitychange", checkUpdate);
setTimeout(checkUpdate, 3000);

const icons = {Fashion: "👗", "Phones & tech": "📱", Home: "🏠", Food: "🍲", Services: "🛠️", Delivery: "🛵", Cleaning: "🧹", Tech: "💻", Tutoring: "📚", Events: "🎉"};
const contactRef = (a, b) => doc(db, "users", a, "contacts", b);
const connected = c => !!(c?.mine && (c.accepted || c.request));
$("mypage").onclick = () => profile(auth.currentUser.uid, auth.currentUser.displayName || "Me");

const LOGO = '<svg class="logo" viewBox="0 0 48 48" aria-hidden="true"><circle cx="22" cy="26" r="20" fill="#fff"/><circle cx="22" cy="26" r="9.5" fill="none" stroke="#2f6bff" stroke-width="6"/><circle cx="38" cy="10" r="7" fill="#ff8a3d" stroke="none"/></svg>';

$("mute").onclick = () => {
  const track = call?.mic?.getAudioTracks()[0];
  if (!track) return;
  track.enabled = !track.enabled;
  face("mute", "mic", track.enabled ? "Mute" : "Unmute"); $("mute").classList.toggle("off", !track.enabled);
};
$("camoff").onclick = () => {
  const track = call?.mic?.getVideoTracks()[0];
  if (!track) return;
  track.enabled = !track.enabled;
  face("camoff", "vidbtn", track.enabled ? "Camera off" : "Camera on"); $("camoff").classList.toggle("off", !track.enabled);
};
$("flip").onclick = async () => {
  const c = call, old = c?.mic?.getVideoTracks()[0];
  if (!old || c.flipping) return;
  c.flipping = true;
  const side = c.side === "environment" ? "user" : "environment";
  old.stop();
  try {
    const next = (await navigator.mediaDevices.getUserMedia({video: {facingMode: side}})).getVideoTracks()[0];
    if (c !== call) next.stop();
    else {
      await c.pc.getSenders().find(x => x.track?.kind === "video")?.replaceTrack(next);
      c.mic.removeTrack(old); c.mic.addTrack(next); c.side = side; $("mine").srcObject = c.mic;
    }
  } catch (e) { alert("Could not switch camera. Tap Flip to try again."); }
  c.flipping = false;
};

$("about").onclick = $("about2").onclick = openIntro;
$("introskip").onclick = () => closeIntro("email");
$("introstart").onclick = $("introend").onclick = () => closeIntro("name");
$("introin").onclick = () => closeIntro("email");
$("intromore").onclick = () => $("introfeatures").scrollIntoView({behavior: "smooth"});

$("rclose").onclick = () => $("reqform").hidden = true;
$("reqform").onsubmit = async e => {
  e.preventDefault();
  const button = e.submitter, me = auth.currentUser.uid, file = $("rphoto").files[0];
  button.disabled = true;
  try {
    if (await emailOk()) {
      await setDoc(doc(db, "users", me), {seller: true}, {merge: true});
      const city = $("rcity").value.trim(), state = $("rregion").value;
      const data = {what: $("rwhat").value.trim(), cat: $("rcat").value, price: $("rbudget").value.trim(), desc: $("rdesc").value.trim(), state, city, where: city + ", " + state};
      if (file) data.photo = await shrink(file, 480, 0.65);
      const edit = $("reqform").dataset.edit;
      if (edit) await updateDoc(doc(db, "listings", edit), data);
      else await addDoc(collection(db, "listings"), {photo: "", ...data, kind: "request", status: "available", count: 0, seller: me, name: auth.currentUser.displayName || "Someone", at: serverTimestamp()});
      $("reqform").reset(); $("reqform").hidden = true;
    }
  } catch (x) { fail(x); }
  button.disabled = false;
};

const statusText = {proposed: "Waiting for seller", accepted: "Accepted", sent: "Sent or ready", completed: "Completed", cancelled: "Cancelled", disputed: "Under review"};
let draft = null;
$("dclose").onclick = () => $("dealform").hidden = true;
$("dealform").onsubmit = async e => {
  e.preventDefault();
  const button = e.submitter, me = auth.currentUser.uid;
  button.disabled = true;
  try {
    if (await emailOk()) {
      await addDoc(collection(db, "deals"), {buyer: me, seller: draft.seller, buyerName: auth.currentUser.displayName || "Buyer", sellerName: draft.sellerName, listing: draft.listing,
        title: $("dtitle").value.trim(), price: $("dprice").value.trim(), method: $("dmethod").value, details: $("dnote").value.trim(), status: "proposed", at: serverTimestamp()});
      $("dealform").hidden = true; home("Deals");
    }
  } catch (x) { fail(x); }
  button.disabled = false;
};
$("mydeals").onclick = () => { $("profile").hidden = true; home("Deals"); };

$("pwipe").onclick = async () => {
  try {
    const docs = (await getDocs(contactsOf(auth.currentUser.uid))).docs;
    const chats = docs.flatMap(d => [{uid: d.id, biz: false}, ...(d.data().biz ? [{uid: d.id, biz: true}] : [])]);
    $("privacy").hidden = true;
    askClear(chats, () => home("Chats"));
  } catch (e) { fail(e); }
};

$("mno").onclick = () => $("msgmenu").hidden = true;
$("go2").onclick = () => { $("welcome").hidden = true; try { localStorage.setItem("welcomed", "1"); } catch (e) {} };

$("bell").onclick = async () => {
  screen("Notifications", false);
  const tabs = el("div", "tabs seg", "");
  for (const t of ["All", "Messages", "Activity"]) el("button", t === "All" ? "on" : "", t, tabs).onclick = e => {
    [...tabs.children].forEach(x => x.className = x === e.target ? "on" : "");
    list.querySelectorAll(".row").forEach(r => r.hidden = t !== "All" && r.dataset.kind !== t);
  };
  const notify = (kind, icon, text, run) => {
    const row = el("button", "row", "");
    row.dataset.kind = kind;
    el("span", "ni", "", row).innerHTML = glyph(icon);
    el("div", "cardinfo", text, row);
    row.onclick = run;
  };
  const v = view, me = auth.currentUser.uid;
  try {
    const calls = (await getDocs(query(collection(db, "users", me, "history"), orderBy("at", "desc"), limit(30)))).docs
      .map(d => d.data()).filter(m => !m.out && !m.answered);
    const chats = await Promise.all(Object.entries(unread).filter(([k, n]) => n && !k.startsWith("g:"))
      .map(async ([key, n]) => { const id = key.replace("biz:", ""); return {id, n, biz: key !== id, name: (await getDoc(doc(db, "users", id))).data()?.name ?? "Someone"}; }));
    if (v !== view) return;
    chats.forEach(c => notify("Messages", c.biz ? "gigs" : "chat", `${c.n} new ${c.biz ? "business " : ""}message(s) from ${c.name}`, () => openChat(c.id, c.name, c.biz)));
    calls.forEach(m => notify("Activity", "phone", `Missed call from ${m.name} · ${time(m)}`, () => home("Calls")));
    const waiting = (await getDocs(contactsOf(me))).docs.filter(d => d.data().request && !d.data().mine);
    for (const d of waiting) {
      const who = (await getDoc(doc(db, "users", d.id))).data()?.name;
      if (v !== view) return;
      if (who) notify("Activity", "people", `${who} wants to connect`, () => profile(d.id, who));
    }
    const todo = (await myDeals()).filter(needsMe);
    const asks2 = (await getDocs(query(collection(db, "listings"), where("seller", "==", me), limit(30)))).docs.filter(d => d.data().kind === "request" && d.data().status !== "sold");
    const offered = await Promise.all(asks2.map(async d => ({d, n: (await getDocs(collection(d.ref, "offers"))).size})));
    if (v !== view) return;
    todo.forEach(d => notify("Activity", "deal", `Deal needs you: ${d.data().title}`, () => dealView(d)));
    offered.filter(x => x.n).forEach(x => notify("Activity", "box", `${x.n} offer(s) on “${x.d.data().what}”`, () => detail(x.d)));
    if (!chats.length && !calls.length && !waiting.length && !todo.length && !offered.some(x => x.n)) el("p", "note", "You're all caught up.");
  } catch (e) { fail(e); }
};

$("admin").onclick = async () => {
  screen("Admin", false);
  const v = view, count = async n => (await getCountFromServer(collection(db, n))).data().count;
  const newest = (n, max) => getDocs(query(collection(db, n), orderBy("at", "desc"), limit(max)));
  try {
    const [users, total, reports, posts] = await Promise.all([count("users"), count("listings"), newest("reports", 20), newest("listings", 30)]);
    if (v !== view) return;
    el("p", "note", `${users} accounts · ${total} posts · ${reports.size} recent reports`);
    const act = (label, box, job) => el("button", "chip", label, box).onclick = () => job().then(() => $("admin").onclick()).catch(fail);
    reports.forEach(d => {
      const r = d.data(), box = el("div", "item", "");
      el("b", "", "Report: " + r.reason, box);
      const who = el("div", "", "About: …", box);
      nameOf(r.about).then(n => who.textContent = "About: " + (n ?? r.about)).catch(() => {});
      if (r.item && !r.item.startsWith("deal:")) act("Remove post", box, () => removeListing(doc(db, "listings", r.item)));
      act("Dismiss", box, () => deleteDoc(d.ref));
    });
    posts.forEach(d => {
      const m = d.data(), box = el("div", "item", ""), on = (m.featuredUntil?.toMillis() ?? 0) > Date.now();
      el("div", "", `${on ? "⭐ " : ""}${m.what ?? m.text} · ${m.name}`, box);
      act(on ? "Unfeature" : "Feature 7 days", box, () => updateDoc(d.ref, {featuredUntil: new Date(Date.now() + (on ? 0 : 604800000))}));
      act("Remove", box, () => removeListing(d.ref));
    });
  } catch (e) { fail(e); }
};

$("text").oninput = () => setGo($("text").value.trim() ? "send" : "mic");
$("send").onsubmit = e => {
  e.preventDefault();
  if (rec) return rec.stop();
  const text = $("text").value.trim();
  if (!text) return record().catch(() => alert("Allow microphone access to send voice notes."));
  send({text});
  $("text").value = ""; setGo("mic");
};
[...nav.children].forEach(b => b.onclick = () => b.dataset.t === "Profile" ? profile(auth.currentUser.uid, auth.currentUser.displayName || "Me") : home(b.dataset.t));
$("back").onclick = () => home("Chats");
$("out").onclick = async () => { await Promise.race([beat(false), new Promise(r => setTimeout(r, 1500))]); signOut(auth); };

document.addEventListener("click", e => {
  const av = e.target.closest?.(".av[data-uid]");
  if (!av) return;
  e.stopPropagation(); e.preventDefault();
  profile(av.dataset.uid, av.dataset.name);
}, true);

let picked = [];
function showPicked() {
  $("thumbs").replaceChildren();
  picked.forEach((file, i) => {
    const img = el("img", "", "", $("thumbs"));
    img.src = URL.createObjectURL(file); img.alt = "Photo " + (i + 1);
    img.onload = () => URL.revokeObjectURL(img.src);
    img.onclick = () => { picked.splice(i, 1); showPicked(); };
  });
}
$("photo").onchange = () => {
  const chosen = [...picked, ...$("photo").files];
  if (chosen.length > 4) alert("Only the first 4 photos are kept.");
  picked = chosen.slice(0, 4); $("photo").value = ""; showPicked();
};
$("sell").addEventListener("reset", () => { picked = []; showPicked(); });

$("rcancel").onclick = () => $("report").hidden = true;
$("report").onsubmit = async e => {
  e.preventDefault();
  const {about, item, after} = reporting, me = auth.currentUser.uid, button = e.submitter;
  button.disabled = true;
  try {
    const ref = doc(collection(db, "reports"));
    await setDoc(ref, {from: me, about, item, reason: `${$("rreason").value}: ${$("rtext").value.trim()}`.slice(0, 500), at: serverTimestamp()});
    if ($("rblock").checked) await setDoc(doc(db, "users", me, "blocked", about), {at: serverTimestamp()});
    $("report").hidden = true;
    alert(`Report received. Reference ${ref.id.slice(0, 6).toUpperCase()}. Our team will review it.`);
    after?.();
  } catch (x) { fail(x); }
  button.disabled = false;
};
document.addEventListener("click", e => {
  const img = e.target.closest?.("#detail .gallery img, #detail > img, .msg img");
  if (!img) return;
  e.stopPropagation();
  zoom(img.src);
}, true);
