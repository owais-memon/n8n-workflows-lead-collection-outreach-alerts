// Builder for WF2 — LinkedIn Activity Commenter (Free / browserless + AI Agent + Gemini).
// Emits wf2-main-commenter.json. Using a builder so large browserless scripts get escaped correctly.
const fs = require('fs');

const ID = (n) => `22222222-2222-4222-8222-2222222220${n}`;

// ---------- browserless automation scripts (run inside Chromium via /function) ----------
// NOTE: LinkedIn DOM changes often. Selectors marked TODO need live verification once the
// instance + a real li_at cookie are available. Each script fails soft (returns ok:false + reason).

const SCRAPE_FN = `export default async function ({ page, context }) {
  const { profileUrl, liAt } = context;
  try {
    await page.setCookie({ name: 'li_at', value: liAt, domain: '.linkedin.com', path: '/', secure: true, httpOnly: true });
    const activityUrl = profileUrl.replace(/\\/+$/, '') + '/recent-activity/all/';
    const resp = await page.goto(activityUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
    const status = resp ? resp.status() : 0;
    if (status >= 400) return { data: { ok: false, reason: 'profile_unreachable_http_' + status }, type: 'application/json' };
    const bodyText = await page.evaluate(() => document.body ? document.body.innerText : '');
    if (/This profile is not available|Page not found|isn.t available|profile-unavailable/i.test(bodyText)) {
      return { data: { ok: false, reason: 'no_linkedin_account' }, type: 'application/json' };
    }
    if (/Sign in|Join now|sign in to LinkedIn/i.test(bodyText) && bodyText.length < 4000) {
      return { data: { ok: false, reason: 'cookie_invalid_or_logged_out' }, type: 'application/json' };
    }
    for (let i = 0; i < 4; i++) {
      await page.evaluate(() => window.scrollBy(0, document.body.scrollHeight));
      await new Promise(r => setTimeout(r, 2000));
    }
    const posts = await page.evaluate(() => {
      const out = [];
      const nodes = document.querySelectorAll('div.feed-shared-update-v2, div.fie-impression-container, .profile-creator-shared-feed-update__container');
      nodes.forEach(n => {
        const textEl = n.querySelector('.update-components-text, .feed-shared-update-v2__description, .update-components-update-v2__commentary');
        const text = textEl ? textEl.innerText.trim() : '';
        const urn = n.getAttribute('data-urn') || (n.querySelector('[data-urn]') ? n.querySelector('[data-urn]').getAttribute('data-urn') : '');
        const linkEl = n.querySelector('a[href*="/feed/update/"]');
        let url = linkEl ? linkEl.href : (urn ? 'https://www.linkedin.com/feed/update/' + urn + '/' : '');
        const hasVideo = !!n.querySelector('video, .update-components-linkedin-video');
        const hasImg = !!n.querySelector('.update-components-image img');
        const isRepost = !!n.querySelector('.update-components-mini-update-v2, .feed-shared-mini-update-v2, .update-components-header__text-view');
        let timeText = '';
        const tEl = n.querySelector('.update-components-actor__sub-description, time, .update-components-actor__sub-description-link');
        if (tEl) timeText = tEl.innerText.trim();
        if (text || url) out.push({ text: text.slice(0, 1200), url, urn, hasVideo, hasImg, isRepost, timeText });
      });
      return out.slice(0, 8);
    });
    return { data: { ok: true, posts }, type: 'application/json' };
  } catch (e) {
    return { data: { ok: false, reason: 'scrape_exception: ' + (e && e.message ? e.message : e) }, type: 'application/json' };
  }
}`;

const COMMENT_FN = `export default async function ({ page, context }) {
  const { postUrl, liAt, commentText } = context;
  try {
    await page.setCookie({ name: 'li_at', value: liAt, domain: '.linkedin.com', path: '/', secure: true, httpOnly: true });
    const resp = await page.goto(postUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
    if (resp && resp.status() >= 400) return { data: { ok: false, reason: 'post_unreachable_http_' + resp.status() }, type: 'application/json' };
    await new Promise(r => setTimeout(r, 3000));
    // Reveal comment box (TODO: verify selector)
    const commentBtn = await page.$('button[aria-label*="Comment"], button.comment-button, button[aria-label="Comment"]');
    if (commentBtn) { await commentBtn.click(); await new Promise(r => setTimeout(r, 1500)); }
    const editor = await page.$('div.ql-editor[contenteditable="true"], div.comments-comment-box__form .ql-editor');
    if (!editor) return { data: { ok: false, reason: 'comment_box_not_found' }, type: 'application/json' };
    await editor.click();
    await page.keyboard.type(commentText, { delay: 35 });
    await new Promise(r => setTimeout(r, 1200));
    // Submit (TODO: verify selector)
    const submit = await page.$('button.comments-comment-box__submit-button, button[class*="comments-comment-box__submit"]');
    if (!submit) return { data: { ok: false, reason: 'submit_button_not_found' }, type: 'application/json' };
    await submit.click();
    await new Promise(r => setTimeout(r, 3000));
    return { data: { ok: true }, type: 'application/json' };
  } catch (e) {
    return { data: { ok: false, reason: 'comment_exception: ' + (e && e.message ? e.message : e) }, type: 'application/json' };
  }
}`;

const FOLLOW_FN = `export default async function ({ page, context }) {
  const { profileUrl, liAt } = context;
  try {
    await page.setCookie({ name: 'li_at', value: liAt, domain: '.linkedin.com', path: '/', secure: true, httpOnly: true });
    const resp = await page.goto(profileUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
    if (resp && resp.status() >= 400) return { data: { ok: false, reason: 'profile_unreachable_http_' + resp.status() }, type: 'application/json' };
    await new Promise(r => setTimeout(r, 2500));
    // Direct Follow button in the top card (TODO: verify selector)
    let clicked = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('main button'));
      const f = btns.find(b => /^\\s*Follow\\s*$/i.test(b.innerText) && b.offsetParent !== null);
      if (f) { f.click(); return true; }
      return false;
    });
    if (!clicked) {
      // Fall back to the "More" menu, then Follow inside it
      const more = await page.$('button[aria-label*="More actions"], main button[aria-label="More actions"]');
      if (more) {
        await more.click();
        await new Promise(r => setTimeout(r, 1200));
        clicked = await page.evaluate(() => {
          const items = Array.from(document.querySelectorAll('div[role="menu"] *, .artdeco-dropdown__content *'));
          const f = items.find(el => /^\\s*Follow\\s*$/i.test(el.innerText) && el.offsetParent !== null);
          if (f) { f.click(); return true; }
          return false;
        });
      }
    }
    if (!clicked) return { data: { ok: false, reason: 'follow_button_not_found_or_already_following' }, type: 'application/json' };
    await new Promise(r => setTimeout(r, 2000));
    return { data: { ok: true }, type: 'application/json' };
  } catch (e) {
    return { data: { ok: false, reason: 'follow_exception: ' + (e && e.message ? e.message : e) }, type: 'application/json' };
  }
}`;

// ---------- Code-node bodies (call browserless via $helpers.httpRequest) ----------
const SCRAPE_CODE = `// Scrape recent posts for this lead via self-hosted browserless. Fails soft -> lead_error.
const lead = $input.first().json;
const base = ($env.BROWSERLESS_URL || '').replace(/\\/+$/, '');
const token = $env.BROWSERLESS_TOKEN || '';
const liAt = $env.LINKEDIN_LI_AT || '';
const profileUrl = lead.LinkedIn_URL || '';
const FN = ${JSON.stringify(SCRAPE_FN)};

if (!base || !liAt) {
  return [{ json: { ...lead, scrape_ok: false, lead_error: true, error_reason: 'missing_env_BROWSERLESS_URL_or_LINKEDIN_LI_AT' } }];
}
if (!profileUrl) {
  return [{ json: { ...lead, scrape_ok: false, lead_error: true, error_reason: 'no_linkedin_account' } }];
}
let result;
try {
  const url = base + '/function' + (token ? ('?token=' + encodeURIComponent(token)) : '');
  result = await this.helpers.httpRequest({
    method: 'POST', url, json: true, timeout: 120000,
    headers: { 'Content-Type': 'application/json' },
    body: { code: FN, context: { profileUrl, liAt } },
  });
} catch (e) {
  return [{ json: { ...lead, scrape_ok: false, lead_error: true, error_reason: 'browserless_error: ' + (e && e.message ? e.message : e) } }];
}
if (!result || result.ok !== true) {
  return [{ json: { ...lead, scrape_ok: false, lead_error: true, error_reason: (result && result.reason) || 'unknown_scrape_failure' } }];
}
return [{ json: { ...lead, scrape_ok: true, lead_error: false, posts: Array.isArray(result.posts) ? result.posts : [] } }];`;

const PICK_CODE = `// Choose a qualifying post (age 3-12h, not a bare repost), dedup vs log. Sets skip_lead/lead_error/proceed.
const data = $input.first().json;
if (data.lead_error) return [{ json: data }]; // already an error -> pass through to Route

const parseHours = (t) => {
  if (!t) return null;
  const s = String(t).toLowerCase();
  const m = s.match(/(\\d+)\\s*(m|h|d|w|mo|yr|min|hour|day|week)/);
  if (!m) return null;
  const n = parseInt(m[1], 10); const u = m[2];
  if (u.startsWith('m') && u !== 'mo') return n / 60;
  if (u.startsWith('h')) return n;
  if (u.startsWith('d')) return n * 24;
  if (u.startsWith('w')) return n * 24 * 7;
  return 99999;
};
const canonical = (u) => { try { const x = new URL(String(u||'')); x.search=''; x.hash=''; let s=x.toString(); return s.endsWith('/')?s.slice(0,-1):s; } catch(e){ return String(u||'').split('?')[0]; } };

const posts = Array.isArray(data.posts) ? data.posts : [];
const inWindow = posts.filter(p => { const h = parseHours(p.timeText); return h !== null && h >= 3 && h <= 12; });
if (inWindow.length === 0) {
  return [{ json: { ...data, skip_lead: true, reason: 'no_post_in_3to12h_window' } }];
}
const commented = $('Read Commented_Posts (log)').all().map(i => i.json);
const fresh = inWindow.filter(p => !commented.some(r => canonical(r.Post_URL) === canonical(p.url)));
if (fresh.length === 0) {
  return [{ json: { ...data, skip_lead: true, reason: 'all_recent_posts_already_commented' } }];
}
const best = fresh[0];
let postType = 'text';
if (best.hasVideo) postType = 'video'; else if (best.hasImg) postType = 'image';
return [{ json: {
  ...data, skip_lead: false, lead_error: false,
  post_url: canonical(best.url), post_text: best.text || '', post_type: postType,
  is_repost: !!best.isRepost, post_urn: best.urn || ''
} }];`;

const QUALITY_CODE = `// Read AI Agent gate + comment, enforce quality, decide send/skip.
const data = $('Pick Qualifying Post + Detect').first().json;
const out = ($('AI Agent · Gate + Comment').first().json || {}).output || {};

if (out.role_qualifies !== true) {
  return [{ json: { ...data, post_action: 'skip', skip_status: 'skipped_role_not_qualified', role_reason: out.role_reason || '' } }];
}
if (out.post_appropriate !== true || out.classification !== 'SUBSTANTIVE') {
  return [{ json: { ...data, post_action: 'skip', skip_status: 'skipped_post_type_' + (out.classification || 'unknown') } }];
}
const comment = String(out.comment || '').trim();
const lower = comment.toLowerCase();
const banned = ['stunning','amazing','loved','incredible','phenomenal','great work','great share','thanks for sharing','well said','fantastic','brilliant work','masterpiece'];
const bannedStart = ['such a','this is','love how','great '];
const hasBanned = banned.some(w => lower.includes(w));
const hasBannedStart = bannedStart.some(s => lower.startsWith(s));
const hasEmDash = comment.includes('\\u2014') || comment.includes('--');
const wc = comment.split(/\\s+/).filter(Boolean).length;
if (!comment || hasBanned || hasBannedStart || hasEmDash || wc > 25 || wc < 8) {
  return [{ json: { ...data, post_action: 'skip', skip_status: 'skipped_low_quality', failed: { hasBanned, hasBannedStart, hasEmDash, wc } } }];
}
const trackingId = 'trk_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10);
return [{ json: { ...data, post_action: 'send', comment_final: comment, specific_detail: out.specific_detail || '', tracking_id: trackingId } }];`;

const POST_COMMENT_CODE = `// Post the comment on LinkedIn via browserless. Fails soft -> action_error for the error path.
const data = $input.first().json;
const base = ($env.BROWSERLESS_URL || '').replace(/\\/+$/, '');
const token = $env.BROWSERLESS_TOKEN || '';
const liAt = $env.LINKEDIN_LI_AT || '';
const FN = ${JSON.stringify(COMMENT_FN)};
let result;
try {
  const url = base + '/function' + (token ? ('?token=' + encodeURIComponent(token)) : '');
  result = await this.helpers.httpRequest({
    method: 'POST', url, json: true, timeout: 120000,
    headers: { 'Content-Type': 'application/json' },
    body: { code: FN, context: { postUrl: data.post_url, liAt, commentText: data.comment_final } },
  });
} catch (e) {
  return [{ json: { ...data, comment_ok: false, lead_error: true, error_reason: 'comment_browserless_error: ' + (e && e.message ? e.message : e) } }];
}
if (!result || result.ok !== true) {
  return [{ json: { ...data, comment_ok: false, lead_error: true, error_reason: 'comment_failed: ' + ((result && result.reason) || 'unknown') } }];
}
return [{ json: { ...data, comment_ok: true, lead_error: false, comment_posted_at: new Date().toISOString() } }];`;

const FIRST_COMMENT_CODE = `// First-ever comment to this person? If yes -> follow after commenting.
const data = $input.first().json;
const log = $('Read Commented_Posts (log)').all().map(i => i.json);
const url = String(data.LinkedIn_URL || '');
const priorSent = log.some(r => String(r.Person_LinkedIn_URL || '') === url && /comment_sent/i.test(String(r.Status || '')));
return [{ json: { ...data, is_first_comment: !priorSent } }];`;

const FOLLOW_CODE = `// Follow the person via browserless (only runs on first comment). Fails soft (non-fatal).
const data = $input.first().json;
const base = ($env.BROWSERLESS_URL || '').replace(/\\/+$/, '');
const token = $env.BROWSERLESS_TOKEN || '';
const liAt = $env.LINKEDIN_LI_AT || '';
const FN = ${JSON.stringify(FOLLOW_FN)};
let followed = false; let reason = '';
try {
  const url = base + '/function' + (token ? ('?token=' + encodeURIComponent(token)) : '');
  const result = await this.helpers.httpRequest({
    method: 'POST', url, json: true, timeout: 90000,
    headers: { 'Content-Type': 'application/json' },
    body: { code: FN, context: { profileUrl: data.LinkedIn_URL, liAt } },
  });
  followed = !!(result && result.ok === true);
  reason = result && result.reason ? result.reason : '';
} catch (e) { reason = 'follow_error: ' + (e && e.message ? e.message : e); }
return [{ json: { ...data, followed, follow_reason: reason } }];`;

const SELECT_CODE = `// Select eligible leads (Signal_Score>50, not cooled-down, has URL), attach main-sheet row index for coloring.
const allLeads = $('Read Master_Leads').all().map((i, idx) => ({ json: i.json, _row: idx + 2 }));
const commented = $('Read Commented_Posts (log)').all().map(i => i.json);
const todayISO = new Date().toISOString().slice(0, 10);
const todayCount = commented.filter(r => String(r.Comment_Timestamp || '').startsWith(todayISO)).length;
const capAdvisory = todayCount >= 50;
const skipStatuses = new Set(['cooldown_company','cooldown_quiet_time','loose_lead','skipped_negative_signal','drafted_awaiting_operator']);
const now = Date.now();
const sixtyDaysAgo = now - 60*24*3600*1000;

const eligible = [];
for (const row of allLeads) {
  const l = row.json;
  const score = parseFloat(l.Signal_Score) || 0;
  if (score <= 50) continue;
  if (skipStatuses.has(String(l.Touch_Status || ''))) continue;
  if (l.Cooldown_Until) { const cd = new Date(l.Cooldown_Until); if (!isNaN(cd) && cd.getTime() > now) continue; }
  if (l.Last_Post_Date) { const lp = new Date(l.Last_Post_Date); if (!isNaN(lp) && lp.getTime() < sixtyDaysAgo) continue; }
  if (!l.LinkedIn_URL) continue;
  eligible.push({ ...l, _main_row: row._row });
}
for (let i = eligible.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = eligible[i]; eligible[i] = eligible[j]; eligible[j] = t; }

const out = [];
const limit = Math.min(eligible.length, 30);
for (let i = 0; i < limit; i++) out.push({ json: { ...eligible[i], today_comment_count: todayCount, cap_advisory: capAdvisory } });
if (out.length === 0) out.push({ json: { no_eligible_leads: true } });
return out;`;

const MASTER_GATE_CODE = `const statusRows = $('Read System_Status').all().map(i => i.json);
const kill = statusRows.find(r => String(r.Status || '').toUpperCase() === 'STOP');
if (kill) return [{ json: { should_proceed: false, reason: 'system_status_STOP' } }];
const now = new Date();
const istNow = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
const istHour = istNow.getUTCHours();
const istDay = istNow.getUTCDay();
if (istDay === 0) return [{ json: { should_proceed: false, reason: 'Sunday' } }];
if (istHour < 11 || istHour >= 20) return [{ json: { should_proceed: false, reason: 'Outside 11-20 IST (now=' + istHour + ')' } }];
const holidays = $('Read Indian_Holidays').all().map(i => i.json);
for (const h of holidays) {
  if (String(h.Pause_Workflows || '').toUpperCase() !== 'TRUE') continue;
  const hd = new Date(h.Date); const rd = new Date(h.Resume_Date);
  if (isNaN(hd) || isNaN(rd)) continue;
  const pauseStart = new Date(hd); pauseStart.setDate(pauseStart.getDate() - 2);
  if (now >= pauseStart && now <= rd) return [{ json: { should_proceed: false, reason: 'holiday_pause: ' + h.Holiday_Name } }];
}
return [{ json: { should_proceed: true } }];`;

// JSON Schema for the structured output parser
const AGENT_SCHEMA = {
  type: 'object',
  properties: {
    role_qualifies: { type: 'boolean' },
    role_reason: { type: 'string' },
    post_appropriate: { type: 'boolean' },
    classification: { type: 'string', enum: ['SUBSTANTIVE', 'ENGAGEMENT_BAIT', 'JOB_OR_HIRING', 'OFF_TOPIC', 'NEGATIVE_SIGNAL'] },
    comment: { type: 'string' },
    specific_detail: { type: 'string' },
  },
  required: ['role_qualifies', 'role_reason', 'post_appropriate', 'classification', 'comment', 'specific_detail'],
};

const AGENT_PROMPT = [
  "You are a BD person at Resonance Digital, a Mumbai VFX / CG / AI studio, deciding whether to comment on a LinkedIn post.",
  "",
  "AUTHOR: {{ $json.Person_Name }} — {{ $json.Designation }} at {{ $json.Company_Name }}",
  "POST TYPE: {{ $json.post_type }} | IS_REPOST: {{ $json.is_repost }}",
  "POST TEXT: {{ JSON.stringify($json.post_text) }}",
  "",
  "Return JSON with exactly these fields:",
  "1. role_qualifies (boolean): true ONLY if the author holds a decision-relevant creative/production role (Producer, Executive Producer, Creative Director, ECD, Head of Production/Content, Account Director, Brand/Marketing lead, Founder/Partner) AT a creative advertising agency OR a film/video/animation/VFX production house. Students, recruiters, generic IT/sales roles, or people at unrelated industries => false.",
  "2. role_reason (string): one short line.",
  "3. post_appropriate (boolean): false if the post is a job opening / hiring announcement, a personal job-change announcement, generic motivational or engagement-bait content, or an opinion unrelated to their creative/production work. true ONLY for substantive work-related content (a project, craft insight, behind-the-scenes, genuine industry point of view).",
  "4. classification (string): one of SUBSTANTIVE | ENGAGEMENT_BAIT | JOB_OR_HIRING | OFF_TOPIC | NEGATIVE_SIGNAL.",
  "5. comment (string): provide a comment ONLY if role_qualifies AND post_appropriate AND classification == SUBSTANTIVE; otherwise empty string. Rules: 12-25 words; reference ONE specific thing from the post; add a small thought or specific question, not just agreement; natural Indian English (words like solid, lovely, really, honestly, ya are fine); do NOT mention Resonance, VFX, CG, or services; do NOT use em-dashes (use commas/periods); do NOT start with 'Such a', 'This is', 'Love how', or 'Great'; BANNED words: stunning, amazing, loved, incredible, phenomenal, great work, great share, thanks for sharing, well said, fantastic, brilliant work, masterpiece.",
  "6. specific_detail (string): short phrase naming what the comment references (for logging).",
].join('\\n');

// ---------- nodes ----------
const nodes = [];
const sticky = (id, content, pos, w, h, color) => ({ id: ID(id), name: 'note_' + id, type: 'n8n-nodes-base.stickyNote', typeVersion: 1, position: pos, parameters: { content, width: w, height: h, color: color || 7 } });
const gsheet = (id, name, pos, sheetName, doc, extra = {}) => ({
  id: ID(id), name, type: 'n8n-nodes-base.googleSheets', typeVersion: 4.7, position: pos,
  parameters: { documentId: { __rl: true, value: doc, mode: 'id' }, sheetName: { __rl: true, value: sheetName, mode: 'name' }, options: {}, ...extra },
  onError: 'continueRegularOutput',
});
const CRM = '<<PASTE_CONSOLIDATED_CRM_WORKBOOK_ID>>';
const LOGS = '<<PASTE_CONSOLIDATED_CRM_WORKBOOK_ID>>';
const code = (id, name, pos, js) => ({ id: ID(id), name, type: 'n8n-nodes-base.code', typeVersion: 2, position: pos, parameters: { mode: 'runOnceForAllItems', language: 'javaScript', jsCode: js } });

// README
nodes.push(sticky('01', "## WF2 — LinkedIn Commenter (FREE: browserless + AI Agent/Gemini)\\n\\n**Flow:** Hourly schedule (11–20 IST, Mon–Sat, holiday-aware) → eligible leads → for each: scrape recent posts via browserless (li_at cookie) → AI Agent (Gemini) gates ROLE (decision-makers at agencies/production houses) + POST TYPE (skips job/hiring, off-topic opinions, engagement-bait, reposts) → posts comment → FOLLOWS on the first-ever comment → logs.\\n\\n**3-sheet logging (same CRM workbook):**\\n- Main = Master_Leads (people). On error the row is painted LIGHT RED + status set.\\n- Errors = Leads_Errors (no LinkedIn account / unreachable / action failed) — full row copied here.\\n- Success = Leads_Success — written by the REPLY MONITOR when a person replies (row painted LIGHT GREEN there).\\n\\n**Mechanism:** self-hosted browserless/chromium (free). The official LinkedIn API node is included but DISABLED — it cannot comment on others' posts or follow (partner-gated).\\n\\n**CONFIG before activating — see the orange CONFIG note.**", [80, 40], 760, 360, 7));

nodes.push(sticky('99', "## ⚙️ CONFIG CHECKLIST (do these before activating)\\n\\n1. Run free browserless:  `docker run -d -p 3000:3000 --name browserless ghcr.io/browserless/chromium`\\n2. Env vars: `BROWSERLESS_URL=http://browserless:3000` (or your host), `BROWSERLESS_TOKEN` (blank if none), `LINKEDIN_LI_AT=<your li_at cookie>` (DevTools → Application → Cookies → www.linkedin.com → li_at).\\n3. Replace `<<PASTE_CONSOLIDATED_CRM_WORKBOOK_ID>>` and `<<PASTE_CONSOLIDATED_CRM_WORKBOOK_ID>>`.\\n4. Create tabs in the CRM workbook: `Leads_Errors`, `Leads_Success` (headers = Master_Leads headers + Error_Reason/Run_Status/Logged_At).\\n5. Env var `MASTER_LEADS_GID` = the numeric gid of the Master_Leads tab (URL `#gid=...`).\\n6. Attach the Google Sheets OAuth2 credential to every Sheets node AND to the two 'Color Row' HTTP nodes (predefined cred type).\\n7. Attach a Google Gemini (PaLM) API credential to the Gemini Chat Model node — free key from aistudio.google.com.\\n8. ⚠️ The browserless DOM selectors (scrape/comment/follow) are best-effort and need ONE live verification pass — LinkedIn changes its DOM.\\n9. Account safety: keep the daily cap + time-gating; automating a real account via li_at risks restriction.", [860, 40], 720, 360, 4));

// Triggers + gates (carried over)
nodes.push({ id: ID('02'), name: 'Schedule · Hourly', type: 'n8n-nodes-base.scheduleTrigger', typeVersion: 1.3, position: [140, 460], parameters: { rule: { interval: [{ field: 'cronExpression', expression: '0 * * * *' }] } } });
nodes.push(gsheet('03', 'Read System_Status', [360, 460], 'System_Status', CRM));
nodes.push(gsheet('04', 'Read Indian_Holidays', [580, 460], 'Indian_Holidays', CRM));
nodes.push(code('05', 'Master Gate', [800, 460], MASTER_GATE_CODE));
nodes.push({ id: ID('06'), name: 'Proceed?', type: 'n8n-nodes-base.if', typeVersion: 2.3, position: [1020, 460], parameters: { conditions: { options: { version: 2, leftValue: '', caseSensitive: true, typeValidation: 'loose' }, conditions: [{ id: 'c-gate', leftValue: '={{ $json.should_proceed }}', rightValue: true, operator: { type: 'boolean', operation: 'true', singleValue: true } }], combinator: 'and' }, options: {} } });
nodes.push({ id: ID('07'), name: 'Skipped This Hour', type: 'n8n-nodes-base.noOp', typeVersion: 1, position: [1240, 600], parameters: {} });
nodes.push(gsheet('08', 'Read Commented_Posts (log)', [1240, 360], 'Commented_Posts', LOGS));
nodes.push(gsheet('09', 'Read Master_Leads', [1460, 360], 'Master_Leads', CRM));
nodes.push(code('10', 'Select Eligible Leads', [1680, 360], SELECT_CODE));
nodes.push({ id: ID('11'), name: 'Per-Lead Loop', type: 'n8n-nodes-base.splitInBatches', typeVersion: 3, position: [1900, 360], parameters: { batchSize: 1, options: {} } });

// Scrape + pick
nodes.push(code('30', 'Scrape Posts (browserless)', [1900, 600], SCRAPE_CODE));
nodes.push(code('19', 'Pick Qualifying Post + Detect', [2120, 600], PICK_CODE));

// Route outcome
nodes.push({ id: ID('31'), name: 'Route Outcome', type: 'n8n-nodes-base.switch', typeVersion: 3.4, position: [2340, 600], parameters: { rules: { values: [
  { conditions: { options: { version: 2, leftValue: '', caseSensitive: true, typeValidation: 'loose' }, conditions: [{ id: 'r-err', leftValue: '={{ $json.lead_error }}', rightValue: true, operator: { type: 'boolean', operation: 'true', singleValue: true } }], combinator: 'and' }, renameOutput: true, outputKey: 'error' },
  { conditions: { options: { version: 2, leftValue: '', caseSensitive: true, typeValidation: 'loose' }, conditions: [{ id: 'r-skip', leftValue: '={{ $json.skip_lead }}', rightValue: true, operator: { type: 'boolean', operation: 'true', singleValue: true } }], combinator: 'and' }, renameOutput: true, outputKey: 'skip' },
] }, options: { fallbackOutput: 'extra' } } });

// AI Agent + sub-nodes
nodes.push({ id: ID('35'), name: 'AI Agent · Gate + Comment', type: '@n8n/n8n-nodes-langchain.agent', typeVersion: 3.1, position: [2560, 480], parameters: { promptType: 'define', text: '=' + AGENT_PROMPT, hasOutputParser: true, options: {} } });
nodes.push({ id: ID('36'), name: 'Google Gemini Chat Model', type: '@n8n/n8n-nodes-langchain.lmChatGoogleGemini', typeVersion: 1.1, position: [2520, 760], parameters: { modelName: 'models/gemini-2.5-flash', options: { temperature: 0.85, maxOutputTokens: 500 } } });
nodes.push({ id: ID('37'), name: 'Structured Output Parser', type: '@n8n/n8n-nodes-langchain.outputParserStructured', typeVersion: 1.3, position: [2720, 760], parameters: { schemaType: 'manual', inputSchema: JSON.stringify(AGENT_SCHEMA, null, 2) } });

// Quality + comment + follow
nodes.push(code('24', 'Parse + Quality Check', [2780, 480], QUALITY_CODE));
nodes.push({ id: ID('25'), name: 'Quality Passed?', type: 'n8n-nodes-base.if', typeVersion: 2.3, position: [3000, 480], parameters: { conditions: { options: { version: 2, leftValue: '', caseSensitive: true, typeValidation: 'loose' }, conditions: [{ id: 'c-q', leftValue: '={{ $json.post_action }}', rightValue: 'send', operator: { type: 'string', operation: 'equals' } }], combinator: 'and' }, options: {} } });
nodes.push(code('38', 'Post Comment (browserless)', [3220, 400], POST_COMMENT_CODE));
nodes.push({ id: ID('39'), name: 'Comment Posted?', type: 'n8n-nodes-base.if', typeVersion: 2.3, position: [3440, 400], parameters: { conditions: { options: { version: 2, leftValue: '', caseSensitive: true, typeValidation: 'loose' }, conditions: [{ id: 'c-cmt', leftValue: '={{ $json.comment_ok }}', rightValue: true, operator: { type: 'boolean', operation: 'true', singleValue: true } }], combinator: 'and' }, options: {} } });
nodes.push(code('40', 'First Comment?', [3660, 300], FIRST_COMMENT_CODE));
nodes.push({ id: ID('41'), name: 'Is First Comment?', type: 'n8n-nodes-base.if', typeVersion: 2.3, position: [3880, 300], parameters: { conditions: { options: { version: 2, leftValue: '', caseSensitive: true, typeValidation: 'loose' }, conditions: [{ id: 'c-first', leftValue: '={{ $json.is_first_comment }}', rightValue: true, operator: { type: 'boolean', operation: 'true', singleValue: true } }], combinator: 'and' }, options: {} } });
nodes.push(code('42', 'Follow Person (browserless)', [4100, 200], FOLLOW_CODE));

// Logging — success comment
nodes.push(gsheet('27', 'Log Comment Sent', [4320, 300], 'Commented_Posts', LOGS, { operation: 'append', columns: { mappingMode: 'defineBelow', value: {
  Person_Name: '={{ $json.Person_Name }}', Company: '={{ $json.Company_Name }}', Person_LinkedIn_URL: '={{ $json.LinkedIn_URL }}',
  Post_URL: '={{ $json.post_url }}', Post_Type: '={{ $json.post_type }}', Post_Summary: "={{ String($json.post_text || '').slice(0,200) }}",
  Comment_Posted: '={{ $json.comment_final }}', Comment_Timestamp: '={{ $json.comment_posted_at || new Date().toISOString() }}',
  Status: '={{ $json.is_first_comment ? (\"comment_sent_and_followed_\" + ($json.followed ? \"ok\" : \"followfail\")) : \"comment_sent\" }}',
  Source_Workflow: 'WF2', Tracking_ID: '={{ $json.tracking_id }}',
}, matchingColumns: [], schema: [] } }));

// Logging — skipped
nodes.push(gsheet('28', 'Log Skipped', [2560, 820], 'Commented_Posts', LOGS, { operation: 'append', columns: { mappingMode: 'defineBelow', value: {
  Person_Name: '={{ $json.Person_Name }}', Company: '={{ $json.Company_Name }}', Person_LinkedIn_URL: '={{ $json.LinkedIn_URL }}',
  Post_URL: "={{ $json.post_url || '' }}", Post_Type: "={{ $json.post_type || '' }}", Post_Summary: "={{ String($json.post_text || '').slice(0,200) }}",
  Comment_Posted: '', Comment_Timestamp: '={{ new Date().toISOString() }}', Status: "={{ $json.skip_status || $json.reason || 'no_post' }}",
  Source_Workflow: 'WF2', Tracking_ID: '',
}, matchingColumns: [], schema: [] } }));

// ERROR path: copy row to Leads_Errors -> color Main row red -> set Run_Status on Master_Leads
nodes.push(gsheet('32', 'Append Error Row', [2560, 1020], 'Leads_Errors', CRM, { operation: 'append', columns: { mappingMode: 'defineBelow', value: {
  Person_Name: '={{ $json.Person_Name }}', Company_Name: '={{ $json.Company_Name }}', Designation: '={{ $json.Designation }}',
  LinkedIn_URL: '={{ $json.LinkedIn_URL }}', Error_Reason: '={{ $json.error_reason }}', Logged_At: '={{ new Date().toISOString() }}', Source_Workflow: 'WF2',
}, matchingColumns: [], schema: [] } }));
nodes.push({ id: ID('33'), name: 'Color Main Row Red', type: 'n8n-nodes-base.httpRequest', typeVersion: 4.4, position: [2780, 1020], parameters: {
  method: 'POST', url: '=https://sheets.googleapis.com/v4/spreadsheets/' + CRM + ':batchUpdate', authentication: 'predefinedCredentialType', nodeCredentialType: 'googleSheetsOAuth2Api',
  sendBody: true, specifyBody: 'json',
  jsonBody: '={\\n  "requests": [{\\n    "repeatCell": {\\n      "range": { "sheetId": {{ $env.MASTER_LEADS_GID }}, "startRowIndex": {{ ($json._main_row || 2) - 1 }}, "endRowIndex": {{ $json._main_row || 2 }}, "startColumnIndex": 0, "endColumnIndex": 26 },\\n      "cell": { "userEnteredFormat": { "backgroundColor": { "red": 0.96, "green": 0.80, "blue": 0.80 } } },\\n      "fields": "userEnteredFormat.backgroundColor"\\n    }\\n  }]\\n}',
  options: { timeout: 15000 },
}, onError: 'continueRegularOutput' });
nodes.push(gsheet('34', 'Set Main Status (error)', [3000, 1020], 'Master_Leads', CRM, { operation: 'update', columns: { mappingMode: 'defineBelow', value: {
  LinkedIn_URL: '={{ $json.LinkedIn_URL }}', Run_Status: "={{ 'error: ' + ($json.error_reason || 'unknown') }}", Run_Status_At: '={{ new Date().toISOString() }}',
}, matchingColumns: ['LinkedIn_URL'], schema: [] } }));

nodes.push({ id: ID('50'), name: 'Run Complete', type: 'n8n-nodes-base.noOp', typeVersion: 1, position: [2120, 360], parameters: {} });

// ---------- connections ----------
const c = {};
const conn = (from, to, fromIndex = 0, type = 'main', toIndex = 0) => {
  c[from] = c[from] || {};
  c[from][type] = c[from][type] || [];
  while (c[from][type].length <= fromIndex) c[from][type].push([]);
  c[from][type][fromIndex].push({ node: to, type, index: toIndex });
};
conn('Schedule · Hourly', 'Read System_Status');
conn('Read System_Status', 'Read Indian_Holidays');
conn('Read Indian_Holidays', 'Master Gate');
conn('Master Gate', 'Proceed?');
conn('Proceed?', 'Read Commented_Posts (log)', 0);
conn('Proceed?', 'Skipped This Hour', 1);
conn('Read Commented_Posts (log)', 'Read Master_Leads');
conn('Read Master_Leads', 'Select Eligible Leads');
conn('Select Eligible Leads', 'Per-Lead Loop');
conn('Per-Lead Loop', 'Run Complete', 0);          // loop done
conn('Per-Lead Loop', 'Scrape Posts (browserless)', 1); // loop body
conn('Scrape Posts (browserless)', 'Pick Qualifying Post + Detect');
conn('Pick Qualifying Post + Detect', 'Route Outcome');
// Switch outputs: 0=error, 1=skip, 2=fallback(proceed)
conn('Route Outcome', 'Append Error Row', 0);
conn('Route Outcome', 'Log Skipped', 1);
conn('Route Outcome', 'AI Agent · Gate + Comment', 2);
conn('Log Skipped', 'Per-Lead Loop');
// error chain
conn('Append Error Row', 'Color Main Row Red');
conn('Color Main Row Red', 'Set Main Status (error)');
conn('Set Main Status (error)', 'Per-Lead Loop');
// agent sub-nodes
conn('Google Gemini Chat Model', 'AI Agent · Gate + Comment', 0, 'ai_languageModel');
conn('Structured Output Parser', 'AI Agent · Gate + Comment', 0, 'ai_outputParser');
// agent -> quality
conn('AI Agent · Gate + Comment', 'Parse + Quality Check');
conn('Parse + Quality Check', 'Quality Passed?');
conn('Quality Passed?', 'Post Comment (browserless)', 0);
conn('Quality Passed?', 'Log Skipped', 1);
conn('Post Comment (browserless)', 'Comment Posted?');
conn('Comment Posted?', 'First Comment?', 0);
conn('Comment Posted?', 'Append Error Row', 1);  // comment failed -> error path
conn('First Comment?', 'Is First Comment?');
conn('Is First Comment?', 'Follow Person (browserless)', 0);
conn('Is First Comment?', 'Log Comment Sent', 1);
conn('Follow Person (browserless)', 'Log Comment Sent');
conn('Log Comment Sent', 'Per-Lead Loop');

const workflow = {
  name: 'WF2 — LinkedIn Commenter (browserless + AI Agent/Gemini)',
  nodes,
  connections: c,
  settings: { executionOrder: 'v1', timezone: 'Asia/Kolkata', saveDataErrorExecution: 'all', saveDataSuccessExecution: 'all', saveManualExecutions: true, executionTimeout: 1800 },
};

fs.writeFileSync('wf2-main-commenter.json', JSON.stringify(workflow, null, 2));
console.log('Wrote wf2-main-commenter.json with', nodes.length, 'nodes and', Object.keys(c).length, 'connection sources.');
