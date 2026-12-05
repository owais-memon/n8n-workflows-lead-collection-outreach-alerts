/**
 * Resonance BD Automation — Logs Workbook Setup
 *
 * Paste this entire file into Extensions → Apps Script of a NEW empty Google Sheets
 * workbook named "Resonance_BD_Logs", then run setupLogsWorkbook() once.
 *
 * Creates 5 high-write tabs. Kept separate from CRM to avoid Sheets API throttling
 * when many workflows concurrently read/write.
 */

function setupLogsWorkbook() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.rename('Resonance_BD_Logs');

  buildCommentedPosts_(ss);
  buildTouchHistory_(ss);
  buildBriefLeaks_(ss);
  buildWorkflowErrors_(ss);
  buildDailyMetrics_(ss);

  const defaultSheet = ss.getSheetByName('Sheet1');
  if (defaultSheet && ss.getSheets().length > 1) {
    ss.deleteSheet(defaultSheet);
  }

  SpreadsheetApp.flush();
  Logger.log('Resonance_BD_Logs workbook setup complete.');
}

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
 * Commented_Posts — WF2 + WF6 log (Tracking_ID added for Telegram callback)
 * ───────────────────────────────────────────────────────────────── */
function buildCommentedPosts_(ss) {
  const headers = [
    'Person_Name',                    // A
    'Company',                        // B (cooldown checks need this)
    'Person_LinkedIn_URL',            // C
    'Post_URL',                       // D
    'Post_Type',                      // E
    'Post_Summary',                   // F
    'Comment_Posted',                 // G
    'Comment_Timestamp',              // H
    'Comment_ID',                     // I (LinkedIn comment ID; null until operator confirms posting)
    'Status',                         // J
    'Their_Response_Text',            // K
    'Response_Timestamp',             // L
    'Response_Sentiment',             // M
    'Follow_Up_Draft',                // N
    'Follow_Up_Send_Date',            // O
    'Follow_Up_Notified_To_You',      // P
    'Source_Workflow',                // Q
    'Tracking_ID'                     // R (NEW: matches Telegram callback_data)
  ];
  const sheet = getOrCreateSheet_(ss, 'Commented_Posts', headers);
  sheet.setColumnWidth(1, 180);
  sheet.setColumnWidth(4, 280);   // Post_URL
  sheet.setColumnWidth(6, 280);   // Post_Summary
  sheet.setColumnWidth(7, 320);   // Comment_Posted
  sheet.setColumnWidth(11, 280);  // Their_Response_Text
  sheet.setColumnWidth(14, 280);  // Follow_Up_Draft
  sheet.setColumnWidth(18, 200);  // Tracking_ID

  const statusValues = [
    'drafted_awaiting_operator',
    'comment_sent',
    'skipped_by_operator',
    'responded',
    'emoji_responded',
    'no_response',
    'no_post',
    'skipped_negative_signal',
    'skipped_low_quality'
  ];
  const statusRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(statusValues, true)
    .setAllowInvalid(true)
    .build();
  sheet.getRange('J2:J').setDataValidation(statusRule);

  const postTypeRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['text', 'image', 'video', 'article_share'], true)
    .setAllowInvalid(true)
    .build();
  sheet.getRange('E2:E').setDataValidation(postTypeRule);

  const sentimentRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['enthusiastic', 'neutral', 'curt', 'questioning'], true)
    .setAllowInvalid(true)
    .build();
  sheet.getRange('M2:M').setDataValidation(sentimentRule);

  const sourceRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['WF2', 'WF6'], true)
    .setAllowInvalid(false)
    .build();
  sheet.getRange('Q2:Q').setDataValidation(sourceRule);

  // Highlight awaiting-operator rows so they're easy to scan
  const awaitingRule = SpreadsheetApp.newConditionalFormatRule()
    .whenTextEqualTo('drafted_awaiting_operator')
    .setBackground('#fff4c7')
    .setRanges([sheet.getRange('J2:J')])
    .build();
  // Highlight responded rows in green
  const respondedRule = SpreadsheetApp.newConditionalFormatRule()
    .whenTextEqualTo('responded')
    .setBackground('#d4edbc')
    .setRanges([sheet.getRange('J2:J')])
    .build();
  sheet.setConditionalFormatRules([awaitingRule, respondedRule]);
}

/* ─────────────────────────────────────────────────────────────────
 * Touch_History — all interactions log (grows forever)
 * ───────────────────────────────────────────────────────────────── */
function buildTouchHistory_(ss) {
  const headers = [
    'Touch_ID',         // A
    'Person_ID',        // B (links to Master_Leads K)
    'Person_Name',      // C (denormalized)
    'Date',             // D
    'Channel',          // E
    'Direction',        // F
    'Content_Summary',  // G
    'Outcome',          // H
    'Workflow_Source'   // I
  ];
  const sheet = getOrCreateSheet_(ss, 'Touch_History', headers);
  sheet.setColumnWidth(1, 280);  // Touch_ID
  sheet.setColumnWidth(7, 320);  // Content_Summary

  const channelRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['comment', 'dm', 'email', 'call', 'whatsapp', 'telegram', 'data_enrichment', 'intel_update'], true)
    .setAllowInvalid(true)
    .build();
  sheet.getRange('E2:E').setDataValidation(channelRule);

  const directionRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['outbound', 'inbound', 'internal'], true)
    .setAllowInvalid(false)
    .build();
  sheet.getRange('F2:F').setDataValidation(directionRule);

  const outcomeRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['replied', 'no_reply', 'meeting_booked', 'dead', ''], true)
    .setAllowInvalid(true)
    .build();
  sheet.getRange('H2:H').setDataValidation(outcomeRule);
}

/* ─────────────────────────────────────────────────────────────────
 * Brief_Leaks — WF5 log (high-priority alerts)
 * ───────────────────────────────────────────────────────────────── */
function buildBriefLeaks_(ss) {
  const headers = [
    'Date_Detected',
    'Person_Name',
    'LinkedIn_URL',
    'Post_URL',
    'Post_Text',
    'Match_Keywords',
    'Notified_Status',
    'Operator_Action'
  ];
  const sheet = getOrCreateSheet_(ss, 'Brief_Leaks', headers);
  sheet.setColumnWidth(3, 280);
  sheet.setColumnWidth(4, 280);
  sheet.setColumnWidth(5, 360);
  sheet.setColumnWidth(8, 320);

  const notifiedRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['yes', 'no'], true)
    .setAllowInvalid(false)
    .build();
  sheet.getRange('G2:G').setDataValidation(notifiedRule);

  // Red highlight when notified but no operator action yet
  const rule = SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied('=AND($G2="yes", ISBLANK($H2))')
    .setBackground('#fce8e6')
    .setRanges([sheet.getRange(`A2:H${sheet.getMaxRows()}`)])
    .build();
  sheet.setConditionalFormatRules([rule]);
}

/* ─────────────────────────────────────────────────────────────────
 * Workflow_Errors — WF8 reads this
 * ───────────────────────────────────────────────────────────────── */
function buildWorkflowErrors_(ss) {
  const headers = [
    'Timestamp',
    'Workflow_Name',
    'Node_Name',
    'Error_Message',
    'Severity',
    'Resolved'
  ];
  const sheet = getOrCreateSheet_(ss, 'Workflow_Errors', headers);
  sheet.setColumnWidth(4, 400);

  const severityRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['low', 'medium', 'high'], true)
    .setAllowInvalid(false)
    .build();
  sheet.getRange('E2:E').setDataValidation(severityRule);

  const resolvedRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['yes', 'no'], true)
    .setAllowInvalid(false)
    .build();
  sheet.getRange('F2:F').setDataValidation(resolvedRule);

  // High-severity + unresolved → red row
  const rule = SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied('=AND($E2="high", $F2="no")')
    .setBackground('#fce8e6')
    .setRanges([sheet.getRange(`A2:F${sheet.getMaxRows()}`)])
    .build();
  sheet.setConditionalFormatRules([rule]);
}

/* ─────────────────────────────────────────────────────────────────
 * Daily_Metrics — WF8 + dashboards
 * ───────────────────────────────────────────────────────────────── */
function buildDailyMetrics_(ss) {
  const headers = [
    'Date',
    'New_Leads_Added',
    'Comments_Posted',
    'Responses_Received',
    'Brief_Leaks_Caught',
    'Loose_Leads_Created',
    'Title_Changes_Detected',
    'API_Costs_Today_INR',
    'Errors_Count'
  ];
  getOrCreateSheet_(ss, 'Daily_Metrics', headers);
}
