/**
 * Resonance BD Automation — CRM Workbook Setup
 *
 * Paste this entire file into Extensions → Apps Script of a NEW empty Google Sheets
 * workbook named "Resonance_BD_CRM", then run setupCrmWorkbook() once.
 *
 * Creates 7 tabs with headers, validations, conditional formatting, and seed data.
 * Idempotent: re-running clears each tab and rebuilds it.
 */

function setupCrmWorkbook() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.rename('Resonance_BD_CRM');

  buildMasterLeads_(ss);
  buildCompaniesInput_(ss);
  buildCredibleVoices_(ss);
  buildCurrentClients_(ss);
  buildApiCredentialsPool_(ss);
  buildIndianHolidays_(ss);
  buildProjectAlumni_(ss);
  buildSystemStatus_(ss);

  // Remove the default Sheet1 if it still exists and is empty
  const defaultSheet = ss.getSheetByName('Sheet1');
  if (defaultSheet && ss.getSheets().length > 1) {
    ss.deleteSheet(defaultSheet);
  }

  SpreadsheetApp.flush();
  Logger.log('Resonance_BD_CRM workbook setup complete.');
}

/* ─────────────────────────────────────────────────────────────────
 * Helper: get or create a sheet, clear it, set headers.
 * ───────────────────────────────────────────────────────────────── */
function getOrCreateSheet_(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  } else {
    sheet.clear();
    sheet.clearConditionalFormatRules();
  }
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  sheet.getRange(1, 1, 1, headers.length)
    .setFontWeight('bold')
    .setBackground('#1f2937')
    .setFontColor('#ffffff');
  sheet.setFrozenRows(1);
  return sheet;
}

/* ─────────────────────────────────────────────────────────────────
 * Master_Leads — primary CRM (Cols A–X; spec 22 + 2 additions)
 * ───────────────────────────────────────────────────────────────── */
function buildMasterLeads_(ss) {
  const headers = [
    'Company_Name',           // A
    'Company_Type',           // B
    'Person_Name',            // C
    'Designation',            // D
    'LinkedIn_URL',           // E
    'Email_Personal',         // F
    'Email_Work',             // G
    'Phone_WhatsApp',         // H
    'Location',               // I
    '_reserved_J',            // J (reserved)
    'Person_ID',              // K
    'Personal_Work_Summary',  // L
    'Company_Recent_Work',    // M
    '_reserved_N',            // N (reserved)
    '_reserved_O',            // O (reserved)
    '_reserved_P',            // P (reserved)
    'Cold_Call_Prep_Brief',   // Q
    'Signal_Score',           // R
    'Last_Updated',           // S
    'Touch_Status',           // T
    'Flags',                  // U
    'Cooldown_Until',         // V
    'Last_Post_Date',         // W (NEW: design change 3)
    'Sources_Used'            // X (NEW: design change 3)
  ];

  const sheet = getOrCreateSheet_(ss, 'Master_Leads', headers);
  sheet.setColumnWidth(1, 180);   // Company_Name
  sheet.setColumnWidth(3, 180);   // Person_Name
  sheet.setColumnWidth(5, 240);   // LinkedIn_URL
  sheet.setColumnWidth(12, 320);  // Personal_Work_Summary
  sheet.setColumnWidth(13, 320);  // Company_Recent_Work
  sheet.setColumnWidth(17, 280);  // Cold_Call_Prep_Brief
  sheet.setColumnWidth(24, 240);  // Sources_Used

  // Company_Type dropdown (Col B)
  const companyTypeRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['agency', 'prodco'], true)
    .setAllowInvalid(false)
    .build();
  sheet.getRange('B2:B').setDataValidation(companyTypeRule);

  // Touch_Status dropdown (Col T) — includes new WF2-assisted values
  const touchStatusValues = [
    'empty',
    'drafted',
    'drafted_awaiting_operator',
    'sent',
    'replied',
    'emailed',
    'lapsed',
    'whatsapp',
    'call',
    'loose_lead',
    'cooldown_company',
    'cooldown_quiet_time',
    'skipped_negative_signal',
    'skipped_low_quality',
    'skipped_by_operator',
    'priority_reach_out'
  ];
  const touchStatusRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(touchStatusValues, true)
    .setAllowInvalid(true)  // allow free-text in case workflows add new ones
    .build();
  sheet.getRange('T2:T').setDataValidation(touchStatusRule);

  applyMasterLeadsConditionalFormatting_(sheet);
}

function applyMasterLeadsConditionalFormatting_(sheet) {
  const rules = [];
  const lastRow = sheet.getMaxRows();

  // 13.1 — Designation (D) red when title changed in last 30 days
  rules.push(
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied(
        '=REGEXMATCH(LOWER(INDIRECT("U"&ROW())), "title_changed_" & TEXT(TODAY()-30,"yyyy-mm-dd"))'
      )
      .setBackground('#f4c7c3')
      .setRanges([sheet.getRange(`D2:D${lastRow}`)])
      .build()
  );

  // 13.2 — Email columns (F, G) red when stale
  rules.push(
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=REGEXMATCH(LOWER(INDIRECT("U"&ROW())), "email_stale_recheck_needed")')
      .setBackground('#f4c7c3')
      .setRanges([sheet.getRange(`F2:G${lastRow}`)])
      .build()
  );

  // 13.3 — Duplicate Person_ID rows: red left border (using background as visual marker; native left-border not available via API)
  rules.push(
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=COUNTIF($K$2:$K, $K2) > 1')
      .setBackground('#fcd2d0')
      .setRanges([sheet.getRange(`A2:A${lastRow}`)])  // tag column A as the duplicate marker
      .build()
  );

  // 13.4 — Departure detected: light red on entire row
  rules.push(
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=REGEXMATCH(LOWER(INDIRECT("U"&ROW())), "departure_detected")')
      .setBackground('#fce8e6')
      .setRanges([sheet.getRange(`A2:X${lastRow}`)])
      .build()
  );

  // 13.5 — Cooldown active: light yellow
  rules.push(
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied(
        '=AND(NOT(ISBLANK(INDIRECT("V"&ROW()))), INDIRECT("V"&ROW()) > TODAY())'
      )
      .setBackground('#fff4c7')
      .setRanges([sheet.getRange(`A2:X${lastRow}`)])
      .build()
  );

  // 13.6 — High signal score (>80): light green
  rules.push(
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=AND(ISNUMBER(INDIRECT("R"&ROW())), INDIRECT("R"&ROW()) > 80)')
      .setBackground('#d4edbc')
      .setRanges([sheet.getRange(`A2:X${lastRow}`)])
      .build()
  );

  sheet.setConditionalFormatRules(rules);
}

/* ─────────────────────────────────────────────────────────────────
 * Companies_Input — the operator queue
 * ───────────────────────────────────────────────────────────────── */
function buildCompaniesInput_(ss) {
  const headers = [
    'Company_Name',
    'Company_Type',
    'Company_LinkedIn_URL',
    'Company_Website',
    'Status',
    'Date_Added',
    'Date_Processed',
    'Notes'
  ];
  const sheet = getOrCreateSheet_(ss, 'Companies_Input', headers);
  sheet.setColumnWidth(1, 200);
  sheet.setColumnWidth(3, 280);
  sheet.setColumnWidth(4, 240);

  const companyTypeRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['agency', 'prodco'], true)
    .setAllowInvalid(false)
    .build();
  sheet.getRange('B2:B').setDataValidation(companyTypeRule);

  const statusRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['pending', 'processed', 'errored'], true)
    .setAllowInvalid(false)
    .build();
  sheet.getRange('E2:E').setDataValidation(statusRule);
}

/* ─────────────────────────────────────────────────────────────────
 * Credible_Voices — populate manually with ~30 names
 * ───────────────────────────────────────────────────────────────── */
function buildCredibleVoices_(ss) {
  const headers = ['Name', 'LinkedIn_URL', 'Title', 'Notes'];
  const sheet = getOrCreateSheet_(ss, 'Credible_Voices', headers);
  sheet.setColumnWidth(1, 200);
  sheet.setColumnWidth(2, 280);
  sheet.setColumnWidth(3, 240);
  sheet.setColumnWidth(4, 320);

  // Example row to show the operator the format
  sheet.getRange(2, 1, 1, 4).setValues([[
    '(example) Piyush Pandey',
    'https://www.linkedin.com/in/example',
    'Chief Creative Officer, Worldwide, Ogilvy',
    'Senior ECD voice. Comments under his posts are seen.'
  ]]);
  sheet.getRange(2, 1, 1, 4).setFontStyle('italic').setFontColor('#888888');
}

/* ─────────────────────────────────────────────────────────────────
 * Current_Clients — Resonance's clients
 * ───────────────────────────────────────────────────────────────── */
function buildCurrentClients_(ss) {
  const headers = [
    'Client_Name',
    'Type',
    'Active_Since',
    'Latest_Project',
    'Latest_Project_Date',  // added per WF7 requirement (operator can ignore for now)
    'Notes'
  ];
  const sheet = getOrCreateSheet_(ss, 'Current_Clients', headers);
  sheet.setColumnWidth(1, 200);
  sheet.setColumnWidth(4, 260);

  const typeRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['brand', 'agency', 'prodco'], true)
    .setAllowInvalid(false)
    .build();
  sheet.getRange('B2:B').setDataValidation(typeRule);
}

/* ─────────────────────────────────────────────────────────────────
 * API_Credentials_Pool — WF0 router reads from this
 * ───────────────────────────────────────────────────────────────── */
function buildApiCredentialsPool_(ss) {
  const headers = [
    'Service',
    'Login_Email',
    'API_Key',
    'Free_Quota_Total',
    'Used_This_Cycle',
    'Cycle_Reset_Date',
    'Status',
    'Priority',
    'Last_Used'
  ];
  const sheet = getOrCreateSheet_(ss, 'API_Credentials_Pool', headers);
  sheet.setColumnWidth(3, 320);

  const serviceRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(
      ['gemini', 'apollo', 'hunter', 'lusha', 'millionverifier',
       'phantombuster', 'apify', 'groq', 'youtube', 'whapi', 'telegram'],
      true
    )
    .setAllowInvalid(true)
    .build();
  sheet.getRange('A2:A').setDataValidation(serviceRule);

  const statusRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['active', 'standby', 'exhausted'], true)
    .setAllowInvalid(false)
    .build();
  sheet.getRange('G2:G').setDataValidation(statusRule);

  // Seed example rows so the operator sees the format
  const seedRows = [
    ['gemini', 'youraccount1@gmail.com', '<<PASTE_GEMINI_KEY_1>>', '1500/day', 0, isoToday_(), 'active', 1, ''],
    ['gemini', 'youraccount2@gmail.com', '<<PASTE_GEMINI_KEY_2>>', '1500/day', 0, isoToday_(), 'standby', 2, ''],
    ['telegram', 'BotFather_bot1', '<<PASTE_TELEGRAM_BOT_TOKEN>>', 'unlimited', 0, '2099-01-01', 'active', 1, ''],
    ['phantombuster', 'youremail@gmail.com', '<<PASTE_PHANTOMBUSTER_KEY>>', 'trial-14days', 0, addDays_(14), 'active', 1, ''],
    ['millionverifier', 'youremail@gmail.com', '<<PASTE_MV_KEY>>', '100/month', 0, addDays_(30), 'active', 1, ''],
    ['lusha', 'youremail@gmail.com', '<<PASTE_LUSHA_KEY>>', '5/month', 0, addDays_(30), 'active', 1, ''],
    ['apollo', 'youremail@gmail.com', '<<PASTE_APOLLO_KEY>>', '60/month', 0, addDays_(30), 'active', 1, ''],
    ['groq', 'youremail@gmail.com', '<<PASTE_GROQ_KEY>>', 'unlimited', 0, '2099-01-01', 'active', 1, ''],
    ['youtube', 'youremail@gmail.com', '<<PASTE_YOUTUBE_DATA_API_KEY>>', '10000/day', 0, isoToday_(), 'active', 1, '']
  ];
  sheet.getRange(2, 1, seedRows.length, headers.length).setValues(seedRows);
  sheet.getRange(2, 1, seedRows.length, headers.length).setFontColor('#666666');

  // Also create a Cred_Locks tab used by the WF0 race fix (claim-then-commit)
  let lockSheet = ss.getSheetByName('Cred_Locks');
  if (lockSheet) {
    lockSheet.clear();
  } else {
    lockSheet = ss.insertSheet('Cred_Locks');
  }
  lockSheet.getRange(1, 1, 1, 6).setValues([[
    'txn_id', 'service', 'login_email', 'estimated_units', 'claimed_at', 'committed'
  ]]);
  lockSheet.getRange(1, 1, 1, 6)
    .setFontWeight('bold').setBackground('#1f2937').setFontColor('#ffffff');
  lockSheet.setFrozenRows(1);
}

/* ─────────────────────────────────────────────────────────────────
 * Indian_Holidays — pre-seeded with national + Maharashtra holidays
 * ───────────────────────────────────────────────────────────────── */
function buildIndianHolidays_(ss) {
  const headers = ['Holiday_Name', 'Date', 'Pause_Workflows', 'Resume_Date'];
  const sheet = getOrCreateSheet_(ss, 'Indian_Holidays', headers);

  // 2026 + early 2027 — national + Maharashtra/Mumbai regional
  // Resume_Date = holiday date + 3 days (5 for Diwali extended pause)
  const holidays = [
    ['Republic Day',          '2026-01-26', true, '2026-01-29'],
    ['Mahashivratri',         '2026-02-15', true, '2026-02-18'],
    ['Holi',                  '2026-03-04', true, '2026-03-07'],
    ['Gudi Padwa',            '2026-03-18', true, '2026-03-21'],
    ['Eid al-Fitr',           '2026-03-21', true, '2026-03-24'],
    ['Ambedkar Jayanti',      '2026-04-14', true, '2026-04-17'],
    ['Maharashtra Day',       '2026-05-01', true, '2026-05-04'],
    ['Eid al-Adha',           '2026-05-27', true, '2026-05-30'],
    ['Independence Day',      '2026-08-15', true, '2026-08-18'],
    ['Eid-e-Milad',           '2026-08-26', true, '2026-08-29'],
    ['Ganesh Chaturthi',      '2026-09-14', true, '2026-09-18'],
    ['Gandhi Jayanti',        '2026-10-02', true, '2026-10-05'],
    ['Dussehra',              '2026-10-19', true, '2026-10-22'],
    ['Diwali',                '2026-11-08', true, '2026-11-15'],
    ['Christmas/New Year',    '2026-12-24', true, '2027-01-03'],
    ['Republic Day',          '2027-01-26', true, '2027-01-29']
  ];
  sheet.getRange(2, 1, holidays.length, 4).setValues(holidays);

  // Highlight rows where pause is active around today
  const rule = SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied('=AND(TODAY() >= $B2 - 2, TODAY() <= $D2)')
    .setBackground('#fff4c7')
    .setRanges([sheet.getRange(`A2:D${sheet.getMaxRows()}`)])
    .build();
  sheet.setConditionalFormatRules([rule]);
}

/* ─────────────────────────────────────────────────────────────────
 * Project_Alumni — long-term relationship layer
 * ───────────────────────────────────────────────────────────────── */
function buildProjectAlumni_(ss) {
  const headers = [
    'Person_Name',
    'Person_ID',
    'Project_Name',
    'Their_Company_During_Project',
    'Project_End_Date',
    'Current_Company',
    'Notes'
  ];
  getOrCreateSheet_(ss, 'Project_Alumni', headers);
}

/* ─────────────────────────────────────────────────────────────────
 * System_Status — the kill switch
 * ───────────────────────────────────────────────────────────────── */
function buildSystemStatus_(ss) {
  let sheet = ss.getSheetByName('System_Status');
  if (sheet) {
    sheet.clear();
    sheet.clearConditionalFormatRules();
  } else {
    sheet = ss.insertSheet('System_Status');
  }
  sheet.getRange('A1').setValue('Status').setFontWeight('bold')
    .setBackground('#1f2937').setFontColor('#ffffff');
  sheet.getRange('A2').setValue('RUN');

  // Named range so workflows can reference =System_Status
  ss.setNamedRange('System_Status', sheet.getRange('A2'));

  const rule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['RUN', 'STOP'], true)
    .setAllowInvalid(false)
    .build();
  sheet.getRange('A2').setDataValidation(rule);

  // Color it: green when RUN, red when STOP
  const rules = [
    SpreadsheetApp.newConditionalFormatRule()
      .whenTextEqualTo('STOP')
      .setBackground('#ea4335').setFontColor('#ffffff').setBold(true)
      .setRanges([sheet.getRange('A2')]).build(),
    SpreadsheetApp.newConditionalFormatRule()
      .whenTextEqualTo('RUN')
      .setBackground('#34a853').setFontColor('#ffffff').setBold(true)
      .setRanges([sheet.getRange('A2')]).build()
  ];
  sheet.setConditionalFormatRules(rules);

  sheet.setColumnWidth(1, 120);
}

/* ─────────────────────────────────────────────────────────────────
 * Date helpers
 * ───────────────────────────────────────────────────────────────── */
function isoToday_() {
  return Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd');
}
function addDays_(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return Utilities.formatDate(d, 'Asia/Kolkata', 'yyyy-MM-dd');
}
