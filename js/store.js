// Local-first document store, synced to the user's account.
//
// Every document lives in localStorage as { data, updated, deleted }. When the
// user is signed in, documents are merged with the `shot_tracker_docs` table,
// newest `updated` timestamp winning per document. Deletes are kept as
// tombstones so they propagate to other devices. Accounts are the ones shared
// with the coaching app (same Supabase project).

import { SUPABASE_URL, SUPABASE_ANON_KEY, ADMIN_EMAIL_SHA256 } from '../config.js';
import { emailOwner } from './owner-email.js';

const DOCS_KEY = 'gs:docs';
const OWNER_KEY = 'gs:owner'; // the account the local documents belong to
const TABLE = 'shot_tracker_docs';

// One-time reset: data saved before accounts arrived is discarded so every
// device starts fresh.
const DATA_VERSION = '2';
if (localStorage.getItem('gs:dataVersion') !== DATA_VERSION) {
  ['gs:docs', 'gs:sync', OWNER_KEY].forEach(k => localStorage.removeItem(k));
  localStorage.setItem('gs:dataVersion', DATA_VERSION);
}

let docs = {};
try { docs = JSON.parse(localStorage.getItem(DOCS_KEY) || '{}'); } catch { docs = {}; }

const listeners = new Set();
// Told about every change made on this device: (key, data or null if removed, what was there before).
const setHooks = new Set();
const afterSet = (key, data, prev) => setHooks.forEach(fn => { try { fn(key, data, prev); } catch { /* a hook never blocks a save */ } });
function persist() { localStorage.setItem(DOCS_KEY, JSON.stringify(docs)); }
function emit() { listeners.forEach(fn => fn()); }
// What the coaching app's pages keep on the device per account (bag, wedge gapping, speed sessions).
const BAG_KEY = 'myBag_v1';
const COACH_KEYS = [BAG_KEY, 'gs:bag', 'wedgeGap_v1', 'speedSessions_v1'];
function clearLocal() {
  docs = {}; persist();
  try { COACH_KEYS.forEach(k => localStorage.removeItem(k)); } catch { /* ignore */ }
  emit();
}

export const store = {
  get(key) { const d = docOf(key); return d && !d.deleted ? d.data : null; },
  list(prefix) {
    // Rounds, while using the app as a student, are the student's.
    const all = acting && prefix.startsWith('round:') ? acting.docs : docs;
    return Object.keys(all).filter(k => k.startsWith(prefix) && !all[k].deleted).map(k => all[k].data);
  },
  set(key, data) {
    const prev = store.get(key);
    if (actingKey(key)) { actSet(key, data, false); afterSet(key, store.get(key), prev); return; }
    docs[key] = { data, updated: Date.now() }; persist(); scheduleSync(); afterSet(key, data, prev);
  },
  remove(key) {
    const prev = store.get(key);
    if (actingKey(key)) { actSet(key, null, true); afterSet(key, null, prev); return; }
    docs[key] = { data: null, updated: Date.now(), deleted: true }; persist(); scheduleSync(); afterSet(key, null, prev);
  },
  onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  onSet(fn) { setHooks.add(fn); },
  exportAll() { return JSON.stringify(docs); },
  importAll(json) {
    const incoming = JSON.parse(json);
    for (const [k, d] of Object.entries(incoming)) {
      if (d && typeof d.updated === 'number' && (!docs[k] || d.updated > docs[k].updated)) docs[k] = d;
    }
    persist(); emit(); scheduleSync();
  },
};

// ---- Using the app as a student ----
// A coach can use the whole app as one of their students (from the student's
// profile in Coaching). Rounds ('round:' documents) then come from and save to
// the student's account through coach_student_docs / coach_put_student_doc
// (STUDENT_ACCESS_SQL), not this device's own documents, which stay untouched.
// Anything the coach adds is marked addedBy, so the student sees it was the coach.
// Kept per tab (sessionStorage), so a reload stays in the mode.
const ACT_KEY = 'gs:act';
let acting = null; // { id, name, email, hcp, docs: { key: { data, updated, deleted } }, pending: [keys] }
try { acting = JSON.parse(sessionStorage.getItem(ACT_KEY) || 'null'); } catch { acting = null; }
const actingKey = key => !!acting && key.startsWith('round:');
function docOf(key) { return actingKey(key) ? acting.docs[key] : docs[key]; }
function actPersist() { try { sessionStorage.setItem(ACT_KEY, JSON.stringify(acting)); } catch { /* full: still in memory */ } }
// When this coach last used the app as each student: { student id: ms } (orders Home's student list).
export const usedAsTimes = () => { try { return JSON.parse(localStorage.getItem('gs:usedAs') || '{}'); } catch { return {}; } };
// The student being used, or null: { id, name, email, hcp }.
export const actingAs = () => (acting ? { id: acting.id, name: acting.name, email: acting.email, hcp: acting.hcp } : null);
export const actState = { saving: false, error: '' }; // for the banner
const actListeners = new Set();
export function onActChange(fn) { actListeners.add(fn); }
const actEmit = () => actListeners.forEach(fn => { try { fn(); } catch { /* ignore */ } });
function actSet(key, data, deleted) {
  const was = acting.docs[key];
  if (!deleted) {
    // Marked as the coach's: new rounds, and every later save of them.
    const by = was && !was.deleted && was.data?.addedBy ? was.data.addedBy : (!was || was.deleted ? { id: sync.user?.id, name: sync.name || 'Coach' } : null);
    if (by && !data.addedBy) data = { ...data, addedBy: by };
  }
  acting.docs[key] = deleted ? { data: null, updated: Date.now(), deleted: true } : { data, updated: Date.now() };
  if (!acting.pending.includes(key)) acting.pending.push(key);
  actPersist(); actSchedule();
}
let actTimer = null, actRunning = false;
function actSchedule(ms = 1500) { clearTimeout(actTimer); actTimer = setTimeout(actFlush, ms); }
// Sends the student's changed rounds; true once nothing is left to send.
export async function actFlush() {
  clearTimeout(actTimer);
  if (!acting || !acting.pending.length) return true;
  if (actRunning) { actSchedule(); return false; }
  const c = getClient();
  if (!c || !sync.user) return false;
  actRunning = true; actState.saving = true; actEmit();
  try {
    for (const key of [...acting.pending]) {
      const d = acting.docs[key];
      const { error } = await c.rpc('coach_put_student_doc', { student: acting.id, doc_key: key, doc: { data: d.data, deleted: !!d.deleted }, doc_updated: d.updated });
      if (error) throw new Error(/coach_put_student_doc/.test(error.message) ? 'the database needs STUDENT_ACCESS_SQL' : error.message);
      if (acting.docs[key] === d) acting.pending = acting.pending.filter(k => k !== key);
    }
    actState.error = '';
  } catch (e) {
    actState.error = errText(e);
    actSchedule(15000); // e.g. no signal: keep trying
  } finally {
    actRunning = false; actState.saving = false; actPersist(); actEmit();
  }
  return !acting.pending.length;
}
window.addEventListener('online', () => { if (acting?.pending.length) actFlush(); });
// Starts using the app as `student` ({ id, name, email, hcp }): loads their rounds.
export async function startActing(student) {
  const c = getClient();
  if (!c || !sync.user) throw new Error('not signed in');
  const { data, error } = await c.rpc('coach_student_docs', { student: student.id });
  if (error) throw new Error(errText(error));
  const sdocs = {};
  for (const r of data || []) if (r.key && r.key.startsWith('round:') && r.doc) sdocs[r.key] = { data: r.doc.data, updated: r.updated, ...(r.doc.deleted ? { deleted: true } : {}) };
  // This device's own round in progress (and its edit state) is set aside until the coach is back.
  const stash = {};
  for (const k of ['gs:currentRound', 'gs:viewOnly', 'gs:editingPast', 'gs:editSnap']) { stash[k] = localStorage.getItem(k); localStorage.removeItem(k); }
  acting = { id: student.id, name: student.name || 'Student', email: student.email || '', hcp: student.hcp || 'pro', docs: sdocs, pending: [], stash };
  try { const used = JSON.parse(localStorage.getItem('gs:usedAs') || '{}'); used[student.id] = Date.now(); localStorage.setItem('gs:usedAs', JSON.stringify(used)); } catch { /* order only */ }
  actPersist(); actEmit(); emit();
}
// Back to the coach's own app. Unsent changes are sent first; `force` leaves without them.
export async function stopActing(force = false) {
  if (!acting) return true;
  const done = await actFlush();
  if (!done && !force) return false;
  for (const [k, v] of Object.entries(acting.stash || {})) { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); }
  acting = null;
  try { sessionStorage.removeItem(ACT_KEY); } catch { /* ignore */ }
  actEmit(); emit();
  return true;
}

// ---- Accounts and sync ----

// The strokes-gained baseline saved on the user's profile (shared with the
// coaching app as hcp_preference: 'pro', '0', '5' ... '30'), as one of LEVELS.
const LEVEL_OF = { pro: 'Pro', 0: 'Scratch' };
export const levelFromPref = p => (p == null ? null : LEVEL_OF[p] || String(p));
const prefFromLevel = l => (l === 'Pro' ? 'pro' : l === 'Scratch' ? '0' : l);

export const sync = {
  status: 'off', // off | signed-out | syncing | ok | error
  error: '',
  user: null,
  get email() { return sync.user?.email || ''; },
  get name() { return sync.user?.user_metadata?.display_name || sync.email; },
  get level() { return levelFromPref(sync.user?.user_metadata?.hcp_preference); },
  // Average total drive in yards, saved on the account (and on this device for
  // when logged out); null when not entered.
  get avgDrive() {
    let local = null;
    try { local = localStorage.getItem('gs:avgDrive'); } catch { /* ignore */ }
    const v = Number(sync.user ? sync.user.user_metadata?.avg_drive ?? local : local);
    return v > 0 ? Math.round(v) : null;
  },
  async setAvgDrive(yds) {
    const v = yds > 0 ? Math.round(yds) : null;
    try { v ? localStorage.setItem('gs:avgDrive', v) : localStorage.removeItem('gs:avgDrive'); } catch { /* ignore */ }
    const c = getClient(); if (!c || !sync.user) return;
    const { data, error } = await c.auth.updateUser({ data: { avg_drive: v } });
    if (error) throw error;
    sync.user = data.user;
  },
  async signIn(email, password) {
    const c = getClient(); if (!c) throw new Error('Accounts are unavailable right now.');
    const { error } = await c.auth.signInWithPassword({ email, password });
    if (error) throw error;
    await init();
  },
  async signUp(email, password, name) {
    const c = getClient(); if (!c) throw new Error('Accounts are unavailable right now.');
    const { data, error } = await c.auth.signUp({ email, password, options: { data: { display_name: name || email.split('@')[0] } } });
    if (error) throw error;
    // Tell the owner about every new account. Supabase answers a sign-up for an
    // address that already has an account with a user with no identities: not new.
    if (data.user && (data.user.identities || []).length) {
      const who = name || email.split('@')[0];
      await emailOwner({ fromName: who, fromEmail: email, subject: 'New F.O.S.S. GOLF account',
        message: `${who} (${email}) just created a F.O.S.S. GOLF account.` });
    }
    if (!data.session) throw new Error('Account created. Confirm the email we sent you, then log in.');
    await init();
  },
  async resetPassword(email) {
    const c = getClient(); if (!c) throw new Error('Accounts are unavailable right now.');
    // The link in the email brings the user back to this page (this address
    // must be in the Supabase project's Redirect URLs list).
    const { error } = await c.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
    if (error) throw error;
  },
  // True after arriving from a password-reset email, until a new password is set.
  recovering: false,
  async setPassword(password) {
    const c = getClient(); if (!c) throw new Error('Accounts are unavailable right now.');
    const { error } = await c.auth.updateUser({ password });
    if (error) throw error;
    sync.recovering = false;
    await init();
  },
  // Saved the same way as the coaching app: on the profile row and the user's metadata.
  async setLevel(level) {
    const c = getClient(); if (!c || !sync.user) return;
    const hcp = prefFromLevel(level);
    await c.from('profiles').update({ hcp_preference: hcp }).eq('id', sync.user.id);
    const { data, error } = await c.auth.updateUser({ data: { hcp_preference: hcp } });
    if (error) throw error;
    sync.user = data.user;
    setStatus(sync.status, sync.error);
  },
  // My Bag: [{ name, carry, total, ... }], kept where the My Bag page (js/bag,
  // from the coaching app) keeps it, and saved on the profile both apps share.
  get bag() { try { return JSON.parse(localStorage.getItem(BAG_KEY) || localStorage.getItem('gs:bag') || '[]') || []; } catch { return []; } },
  // Fetch the saved bag: its clubs and yardages win, anything else kept on this device (imported shots) stays.
  async loadBag() {
    const c = getClient(); if (!c || !sync.user) return;
    const { data, error } = await c.from('profiles').select('bag_clubs').eq('id', sync.user.id).single();
    if (error || !data || !Array.isArray(data.bag_clubs) || !data.bag_clubs.length) return;
    const local = {}; for (const club of sync.bag) if (club && club.name) local[club.name] = club;
    const merged = data.bag_clubs.filter(club => club && club.name).map(club => ({ ...(local[club.name] || {}), ...club }));
    try { localStorage.setItem(BAG_KEY, JSON.stringify(merged)); } catch { /* ignore */ }
  },
  async setName(name) {
    const c = getClient(); if (!c || !sync.user) throw new Error('Log in first.');
    const { data, error } = await c.auth.updateUser({ data: { display_name: name } });
    if (error) throw error;
    sync.user = data.user;
    setStatus(sync.status, sync.error);
  },
  async changePassword(password) {
    const c = getClient(); if (!c || !sync.user) throw new Error('Log in first.');
    const { error } = await c.auth.updateUser({ password });
    if (error) throw error;
  },
  async signOut() {
    const c = getClient(); if (c) await c.auth.signOut();
    localStorage.removeItem(OWNER_KEY); clearLocal();
    await init();
  },
  // Delete the account for good (shared with the coaching app, so it goes
  // there too): checks the password, then the database's delete_my_account()
  // (DELETE_ACCOUNT_SQL) removes the user and their rows, then this device
  // forgets everything.
  async deleteAccount(password) {
    const c = getClient(); if (!c || !sync.user) throw new Error('Log in first.');
    const { error: authErr } = await c.auth.signInWithPassword({ email: sync.email, password });
    if (authErr) throw new Error('That password is not right.');
    const { error } = await c.rpc('delete_my_account');
    if (error) throw new Error(/delete_my_account/.test(error.message) ? 'Account deletion isn’t switched on yet. Please try again later.' : error.message);
    await c.auth.signOut({ scope: 'local' }).catch(() => {});
    localStorage.removeItem(OWNER_KEY); clearLocal();
    ['gs:avgDrive', BAG_KEY, 'gs:bag'].forEach(k => { try { localStorage.removeItem(k); } catch { /* ignore */ } });
    await init();
  },
  now: () => runSync(),
  onStatus(fn) { statusListeners.add(fn); },
};

// An error as a person should read it: no signal reads as such, not as
// "TypeError: Failed to fetch"; anything else is its own message, after `prefix`.
export function errText(e, prefix = '') {
  const m = (e && (e.message || e.error_description)) || String(e || '');
  if (/failed to fetch|networkerror|load failed|network request failed|fetch failed/i.test(m) || (typeof navigator !== 'undefined' && navigator.onLine === false)) return 'No connection, try again';
  return prefix + m;
}

const statusListeners = new Set();
function setStatus(status, error = '') { sync.status = status; sync.error = error; statusListeners.forEach(fn => fn()); }

let client = null;
function getClient() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !window.supabase) return null;
  if (!client) {
    client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    client.auth.onAuthStateChange(event => {
      if (event !== 'PASSWORD_RECOVERY') return;
      sync.recovering = true;
      location.hash = '#/account';
      setStatus(sync.status, sync.error);
    });
  }
  return client;
}

export async function init() {
  const c = getClient();
  sync.user = null;
  if (!c) return setStatus('off');
  try {
    const { data } = await c.auth.getSession();
    if (!data.session) return setStatus('signed-out');
    const { data: fresh } = await c.auth.getUser();
    sync.user = fresh.user || data.session.user;
    // Local documents belong to whoever last signed in here; never mix accounts.
    const owner = localStorage.getItem(OWNER_KEY);
    if (owner && owner !== sync.user.id) clearLocal();
    localStorage.setItem(OWNER_KEY, sync.user.id);
    sync.loadBag().catch(() => {});
    await runSync();
  } catch (e) { setStatus('error', e.message || String(e)); }
}

let timer = null;
function scheduleSync() {
  if (!sync.user) return;
  clearTimeout(timer);
  timer = setTimeout(runSync, 1500);
}

let running = false, again = false;
async function runSync() {
  const c = getClient();
  if (!c || !sync.user) return;
  if (running) { again = true; return; }
  running = true; setStatus('syncing');
  try {
    const { data: rows, error } = await c.from(TABLE).select('key, doc, updated');
    if (error) throw error;
    const remote = {};
    let changed = false;
    for (const r of rows) {
      remote[r.key] = r.updated;
      if (!docs[r.key] || r.updated > docs[r.key].updated) {
        docs[r.key] = { data: r.doc.data, updated: r.updated, ...(r.doc.deleted ? { deleted: true } : {}) };
        changed = true;
      }
    }
    const push = Object.entries(docs)
      .filter(([k, d]) => !(k in remote) || d.updated > remote[k])
      .map(([k, d]) => ({ user_id: sync.user.id, key: k, updated: d.updated, doc: { data: d.data, deleted: !!d.deleted } }));
    if (push.length) {
      const { error: e2 } = await c.from(TABLE).upsert(push, { onConflict: 'user_id,key' });
      if (e2) throw e2;
    }
    if (changed) { persist(); emit(); }
    setStatus('ok');
  } catch (e) {
    setStatus('error', e.message || String(e));
  } finally {
    running = false;
    if (again) { again = false; scheduleSync(); }
  }
}

window.addEventListener('online', () => runSync());
document.addEventListener('visibilitychange', () => { if (!document.hidden) runSync(); });

// Run once in the Supabase SQL editor to create this app's table.
export const SETUP_SQL = `create table if not exists shot_tracker_docs (
  user_id uuid not null references auth.users on delete cascade,
  key text not null,
  doc jsonb not null,
  updated bigint not null,
  primary key (user_id, key)
);
alter table shot_tracker_docs enable row level security;
create policy "own rows" on shot_tracker_docs for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);`;

// Lets a signed-in user delete their own account (Settings → Delete account;
// the App Store requires it). Their rows here go first, then the auth user,
// which cascades to every table that references it with on delete cascade.
// Run DELETE_ACCOUNT_SQL once in the Supabase SQL editor.
export const DELETE_ACCOUNT_SQL = `create or replace function delete_my_account() returns void
  language plpgsql security definer set search_path = public, auth
  as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in'; end if;
  delete from public.shot_tracker_docs where user_id = uid;
  delete from public.live_rounds where user_id = uid;
  delete from auth.users where id = uid;
end $$;
revoke all on function delete_my_account() from public, anon;
grant execute on function delete_my_account() to authenticated;`;

// ---------- published course outlines ----------
// An admin's outline edits are published to `course_edits`, which everyone
// (signed in or not) can read and only admins (config.js) can write, so they
// go live for every account. Run COURSE_EDITS_SQL once in the Supabase SQL editor.

const ADMIN_CHECK = `encode(sha256(convert_to(lower(auth.jwt() ->> 'email'), 'UTF8')), 'hex') in (${ADMIN_EMAIL_SHA256.map(x => `'${x}'`).join(', ')})`;
export const COURSE_EDITS_SQL = `create table if not exists course_edits (
  course_id text primary key,
  doc jsonb not null,
  updated bigint not null,
  updated_by uuid default auth.uid()
);
alter table course_edits enable row level security;
drop policy if exists "everyone reads" on course_edits;
create policy "everyone reads" on course_edits for select using (true);
drop policy if exists "admins write" on course_edits;
create policy "admins write" on course_edits for all to authenticated
  using (${ADMIN_CHECK}) with check (${ADMIN_CHECK});`;

// Every published course: { [courseId]: { features, ob, updated } }, or null if unavailable.
export async function fetchPublishedCourses() {
  const c = getClient();
  if (!c) return null;
  const { data, error } = await c.from('course_edits').select('course_id, doc, updated');
  if (error) return null;
  return Object.fromEntries(data.map(r => [r.course_id, { ...r.doc, updated: r.updated }]));
}
// Take a course's published outlines down: everyone goes back to the course file.
export async function unpublishCourse(id) {
  const c = getClient();
  if (!c || !sync.user) throw new Error('not signed in');
  const { error } = await c.from('course_edits').delete().eq('course_id', id);
  if (error) throw new Error(error.message);
}
// Publish a course's outlines for everyone. Throws with a reason if it can't.
export async function publishCourse(id, doc, updated) {
  const c = getClient();
  if (!c || !sync.user) throw new Error('not signed in');
  const { error } = await c.from('course_edits').upsert({ course_id: id, doc, updated }, { onConflict: 'course_id' });
  if (error) throw new Error(error.message);
}

// ---------- course requests ----------
// A logged-in player asks for a course to be added (Submit a new course, on
// GPS Overview and New Round). Players add and see their own; only admins
// (config.js) see them all and set their status, in Settings. Run
// COURSE_REQUESTS_SQL once in the Supabase SQL editor.
export const COURSE_REQUESTS_SQL = `create table if not exists course_requests (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  email text default (auth.jwt() ->> 'email'),
  who text check (char_length(who) <= 80),
  name text not null check (char_length(name) between 2 and 120),
  place text check (char_length(place) <= 120),
  notes text check (char_length(notes) <= 1000),
  status text not null default 'new' check (status in ('new', 'building', 'added', 'declined')),
  created timestamptz not null default now()
);
alter table course_requests enable row level security;
drop policy if exists "players add their own" on course_requests;
create policy "players add their own" on course_requests for insert to authenticated
  with check (auth.uid() = user_id and status = 'new');
drop policy if exists "own or admin reads" on course_requests;
create policy "own or admin reads" on course_requests for select to authenticated
  using (auth.uid() = user_id or ${ADMIN_CHECK});
drop policy if exists "admins update" on course_requests;
create policy "admins update" on course_requests for update to authenticated
  using (${ADMIN_CHECK}) with check (${ADMIN_CHECK});
drop policy if exists "admins delete" on course_requests;
create policy "admins delete" on course_requests for delete to authenticated using (${ADMIN_CHECK});`;

const REQ_SETUP = /course_requests/;
const reqError = error => new Error(REQ_SETUP.test(error.message) ? 'Course requests aren\'t set up yet (COURSE_REQUESTS_SQL in store.js)' : error.message);
export async function submitCourseRequest({ name, place, notes }) {
  const c = getClient();
  if (!c || !sync.user) throw new Error('Log in to submit a course');
  const { error } = await c.from('course_requests').insert({ name, place: place || null, notes: notes || null, who: sync.name || null });
  if (error) throw reqError(error);
}
// Every request, newest first (an admin sees all of them; anyone else only their own).
export async function fetchCourseRequests() {
  const c = getClient();
  if (!c || !sync.user) throw new Error('not signed in');
  const { data, error } = await c.from('course_requests').select('*').order('created', { ascending: false });
  if (error) throw reqError(error);
  return data;
}
export async function setCourseRequestStatus(id, status) {
  const c = getClient();
  if (!c || !sync.user) throw new Error('not signed in');
  const { error } = await c.from('course_requests').update({ status }).eq('id', id);
  if (error) throw reqError(error);
}
// How many requests are still New and arrived after the admin last opened Settings (0 if it can't tell).
const REQ_SEEN = 'gs:courseReqSeen';
export async function countNewCourseRequests() {
  const c = getClient();
  if (!c || !sync.user) return 0;
  let seen = '1970-01-01T00:00:00Z';
  try { seen = localStorage.getItem(REQ_SEEN) || seen; } catch {}
  const { count, error } = await c.from('course_requests').select('id', { count: 'exact', head: true }).eq('status', 'new').gt('created', seen);
  return error ? 0 : count || 0;
}
export function markCourseRequestsSeen() { try { localStorage.setItem(REQ_SEEN, new Date().toISOString()); } catch {} }

// ---------- who may be a coach ----------
// Players save their own role (Settings > Account Role), so the database checks
// it: only an admin can make someone an admin, Coach needs an admin's approval
// (an approved coach_requests row), and a player's own coach request always
// starts as pending. Run ROLE_GUARD_SQL once in the Supabase SQL editor.
// (The SQL editor itself, with no signed-in user, is never blocked.)
export const ROLE_GUARD_SQL = `create or replace function is_app_admin() returns boolean
  language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from profiles where id = auth.uid()), false) or (${ADMIN_CHECK})
$$;

create or replace function guard_profile_role() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or is_app_admin() then return new; end if;
  if tg_op = 'INSERT' then
    new.is_admin := false;
    if new.role = 'coach' then new.role := 'student'; end if;
    return new;
  end if;
  if new.is_admin is distinct from old.is_admin then
    raise exception 'Only an admin can change admin access';
  end if;
  if new.role = 'coach' and old.role is distinct from 'coach'
     and not exists (select 1 from coach_requests where user_id = new.id and status = 'approved') then
    raise exception 'Coach access needs an admin''s approval';
  end if;
  return new;
end $$;
drop trigger if exists guard_profile_role on profiles;
create trigger guard_profile_role before insert or update on profiles
  for each row execute function guard_profile_role();

create or replace function guard_coach_request() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or is_app_admin() then return new; end if;
  if tg_op = 'INSERT' then new.status := 'pending'; return new; end if;
  raise exception 'Only an admin can change a coach request';
end $$;
drop trigger if exists guard_coach_request on coach_requests;
create trigger guard_coach_request before insert or update on coach_requests
  for each row execute function guard_coach_request();`;

// ---------- live view ----------
// A round shared by link: the scorer's device keeps a copy of the round in
// `live_rounds` under a long random id, and anyone with that id (logged in or
// not) can read it through live_round(). Only the owner can write, and nobody
// can list other people's rounds. Run LIVE_SQL once in the Supabase SQL editor.
export const LIVE_SQL = `create table if not exists live_rounds (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  doc jsonb not null,
  updated bigint not null
);
alter table live_rounds enable row level security;
drop policy if exists "own rows" on live_rounds;
create policy "own rows" on live_rounds for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create or replace function live_round(share_id text) returns jsonb
  language sql stable security definer set search_path = public
  as $$ select doc from live_rounds where id = share_id $$;
grant execute on function live_round(text) to anon, authenticated;`;

// The shared round with this id, or null if there is none. Throws if it can't be reached.
export async function fetchLive(id) {
  const c = getClient();
  if (!c) throw new Error('unavailable');
  const { data, error } = await c.rpc('live_round', { share_id: id });
  if (error) throw new Error(error.message);
  return data || null;
}
export async function pushLive(id, doc) {
  const c = getClient();
  if (!c || !sync.user) throw new Error('not signed in');
  const { error } = await c.from('live_rounds').upsert({ id, user_id: sync.user.id, doc, updated: Date.now() }, { onConflict: 'id' });
  if (error) throw new Error(error.message);
}
export async function deleteLive(id) {
  const c = getClient();
  if (!c || !sync.user) return;
  await c.from('live_rounds').delete().eq('id', id);
}

// ---------- coaching ----------
// The coaching pages (js/coaching) use the same client and the coaching app's
// own tables. A coach reads their students' rounds from this app through two
// functions, which only answer for students on the caller's roster
// (coach_students). Run COACHING_SQL once in the Supabase SQL editor.
export const supabaseClient = () => getClient();
export const COACHING_SQL = `create or replace function coach_student_docs(student uuid)
  returns table(key text, doc jsonb, updated bigint)
  language sql stable security definer set search_path = public
  as $$ select d.key, d.doc, d.updated from shot_tracker_docs d
        where d.user_id = student and d.key like 'round:%'
          and exists (select 1 from coach_students cs where cs.coach_id = auth.uid() and cs.student_id = student) $$;
grant execute on function coach_student_docs(uuid) to authenticated;
create or replace function coach_live_rounds()
  returns table(id text, student_id uuid, doc jsonb, updated bigint)
  language sql stable security definer set search_path = public
  as $$ select l.id, l.user_id, l.doc, l.updated from live_rounds l
        where (l.doc->>'live')::boolean is true
          and l.updated > (extract(epoch from now()) * 1000)::bigint - 6 * 3600 * 1000
          and exists (select 1 from coach_students cs where cs.coach_id = auth.uid() and cs.student_id = l.user_id) $$;
grant execute on function coach_live_rounds() to authenticated;
create or replace function coach_save_student_doc(student uuid, doc_key text, doc jsonb, doc_updated bigint)
  returns void language plpgsql security definer set search_path = public
  as $$ begin
    if doc_key not like 'round:%' then raise exception 'only rounds can be edited'; end if;
    if not exists (select 1 from coach_students cs where cs.coach_id = auth.uid() and cs.student_id = student)
      then raise exception 'not your student'; end if;
    update shot_tracker_docs set doc = coach_save_student_doc.doc, updated = doc_updated
      where user_id = student and key = doc_key;
    if not found then raise exception 'round not found'; end if;
  end $$;
grant execute on function coach_save_student_doc(uuid, text, jsonb, bigint) to authenticated;
alter table notifications add column if not exists round_id text;`;
// Lets a coach use the app as one of their students (Coaching → a student →
// Use app as …): add, edit and delete the student's rounds, combines, practice
// sessions and swing journal entries. Only for students on the coach's roster.
// Run STUDENT_ACCESS_SQL once in the Supabase SQL editor.
export const STUDENT_ACCESS_SQL = `-- Is this player one of my students?
create or replace function is_my_student(student uuid) returns boolean
  language sql stable security definer set search_path = public
  as $$ select exists (select 1 from coach_students cs where cs.coach_id = auth.uid() and cs.student_id = student)
         or exists (select 1 from profiles p where p.id = student and p.coach_id = auth.uid()) $$;
grant execute on function is_my_student(uuid) to authenticated;

-- Rounds: add, edit or delete (a delete is kept as a tombstone, as the app's own sync does).
-- A save older than what's there is ignored, so a student's newer edit is never overwritten.
create or replace function coach_put_student_doc(student uuid, doc_key text, doc jsonb, doc_updated bigint)
  returns void language plpgsql security definer set search_path = public
  as $$ begin
    if doc_key not like 'round:%' then raise exception 'only rounds can be changed'; end if;
    if not is_my_student(student) then raise exception 'not your student'; end if;
    insert into shot_tracker_docs (user_id, key, doc, updated)
      values (student, doc_key, coach_put_student_doc.doc, doc_updated)
      on conflict (user_id, key) do update set doc = excluded.doc, updated = excluded.updated
      where shot_tracker_docs.updated < excluded.updated;
  end $$;
grant execute on function coach_put_student_doc(uuid, text, jsonb, bigint) to authenticated;

-- Combines, practice sessions and swing journal: who added a row, when it was the coach.
alter table combine_scores add column if not exists added_by uuid;
alter table practice_sessions add column if not exists added_by uuid;
alter table swing_journal_entries add column if not exists added_by uuid;

-- ...and a coach can read, add, edit and delete them for their students.
drop policy if exists "coach manages student combines" on combine_scores;
create policy "coach manages student combines" on combine_scores for all to authenticated
  using (is_my_student(user_id)) with check (is_my_student(user_id));
drop policy if exists "coach manages student practice" on practice_sessions;
create policy "coach manages student practice" on practice_sessions for all to authenticated
  using (is_my_student(user_id)) with check (is_my_student(user_id));
drop policy if exists "coach manages student journal" on swing_journal_entries;
create policy "coach manages student journal" on swing_journal_entries for all to authenticated
  using (is_my_student(user_id)) with check (is_my_student(user_id));`;

// Tell the signed-in player's coach about something new (e.g. a round they
// just finished), as a notification in the coach's Recent Activity. Finds the
// coach from the profile, or from coach_students. Quietly does nothing offline
// or without a coach.
export async function notifyCoach({ type, title, message, round_id }) {
  const c = getClient();
  if (!c || !sync.user) return;
  if (acting) return; // a coach using the app as a student: nobody to tell
  try {
    const uid = sync.user.id;
    const { data: prof } = await c.from('profiles').select('coach_id, display_name').eq('id', uid).single();
    let coachId = prof?.coach_id || null;
    if (!coachId) {
      const { data: link } = await c.from('coach_students').select('coach_id').eq('student_id', uid).limit(1);
      coachId = link?.[0]?.coach_id || null;
    }
    if (!coachId) return;
    const name = prof?.display_name || sync.name || 'A student';
    const row = { user_id: coachId, type, title: title.replace('{name}', name), message: message.replace('{name}', name), student_id: uid, student_name: name, read: false, created_at: new Date().toISOString() };
    let { error } = await c.from('notifications').insert(round_id ? { ...row, round_id } : row);
    if (error && round_id) ({ error } = await c.from('notifications').insert(row)); // older tables have no round_id
    if (error) console.warn('[notify] coach notification failed:', error.message);
  } catch (e) { console.warn('[notify] coach notification failed:', e); }
}
// The signed-in coach's students: [{ student_id, student_name }] (none for a player).
export async function fetchCoachStudents() {
  const c = getClient();
  if (!c || !sync.user) return [];
  const { data, error } = await c.from('coach_students').select('student_id, student_name').eq('coach_id', sync.user.id).order('student_name', { ascending: true });
  if (error) throw new Error(error.message);
  return data || [];
}
// When each student was last active, as { student id: ms }: the newest
// notification they sent this coach or the newest round they saved, whichever is later.
export async function fetchStudentActivity(students) {
  const c = getClient(), last = {};
  if (!c || !sync.user) return last;
  const note = (id, at) => { if (id && at > (last[id] || 0)) last[id] = at; };
  try {
    const { data } = await c.from('notifications').select('student_id, created_at').eq('user_id', sync.user.id).order('created_at', { ascending: false }).limit(500);
    (data || []).forEach(n => note(n.student_id, Date.parse(n.created_at) || 0));
  } catch { /* rounds only */ }
  await Promise.all(students.map(async st => {
    try { (await fetchStudentRounds(st.student_id)).forEach(r => note(st.student_id, r.updated || 0)); } catch { /* notifications only */ }
  }));
  return last;
}
// Someone's My Bag clubs (a coach reading a student's): [{ name, carry, total, ... }].
export async function fetchBagOf(userId) {
  const c = getClient();
  if (!c || !sync.user) throw new Error('not signed in');
  const { data, error } = await c.from('profiles').select('bag_clubs').eq('id', userId).single();
  if (error) throw new Error(error.message);
  return Array.isArray(data?.bag_clubs) ? data.bag_clubs.filter(x => x && x.name) : [];
}
// A student's rounds from this app (for their coach). Throws if they can't be read.
export async function fetchStudentRounds(studentId) {
  const c = getClient();
  if (!c || !sync.user) throw new Error('not signed in');
  const { data, error } = await c.rpc('coach_student_docs', { student: studentId });
  if (error) throw new Error(error.message);
  return (data || []).filter(r => r.doc && !r.doc.deleted && r.doc.data).map(r => r.doc.data);
}
// A coach saving an edited round back to their student's account (only an
// existing round of a student on their roster). Their devices pick it up on
// the next sync, as it's newer.
export async function saveStudentRound(studentId, round) {
  const c = getClient();
  if (!c || !sync.user) throw new Error('not signed in');
  const updated = Date.now();
  const data = { ...round, updated };
  const { error } = await c.rpc('coach_save_student_doc', { student: studentId, doc_key: 'round:' + round.id, doc: { data, deleted: false }, doc_updated: updated });
  if (error) throw new Error(/coach_save_student_doc/.test(error.message) ? 'the database needs the coach-edit function (COACHING_SQL in store.js)' : error.message);
  round.updated = updated;
}
// After a coach edits a round: the New Round notification for it (in the
// coach's own Recent Activity) gets the new score line. The notification is the
// one with the round's id, or, for those sent before notifications had one, the
// student's New Round at that course sent on the day played or the next two.
export async function updateRoundNotification(studentId, round, line) {
  const c = getClient();
  if (!c || !sync.user || !line) return;
  let { data, error } = await c.from('notifications').select('id, message, created_at, round_id')
    .eq('user_id', sync.user.id).eq('student_id', studentId).eq('type', 'new_round');
  if (error) throw new Error(error.message);
  const day = Date.parse((round.date || '') + 'T00:00:00');
  const at = n => Date.parse(n.created_at);
  let rows = (data || []).filter(n => n.round_id === round.id);
  if (!rows.length && round.courseName && day) {
    rows = (data || []).filter(n => !n.round_id && n.message.includes(` at ${round.courseName}`) && at(n) >= day && at(n) < day + 3 * 86400000)
      .sort((a, b) => at(a) - at(b)).slice(0, 1);
  }
  for (const n of rows) {
    const base = n.message.replace(/ · \d+ \([^)]*\) over \d+ holes?$/, '');
    const message = base + line;
    if (message === n.message && n.round_id === round.id) continue;
    const { error: e2 } = await c.from('notifications').update({ message, round_id: round.id }).eq('id', n.id);
    if (e2) throw new Error(e2.message);
  }
}
// The coach's students who are playing right now: [{ id (share id), student_id, doc, updated }].
export async function fetchStudentsLive() {
  const c = getClient();
  if (!c || !sync.user) return [];
  const { data, error } = await c.rpc('coach_live_rounds');
  if (error) throw new Error(error.message);
  return data || [];
}
