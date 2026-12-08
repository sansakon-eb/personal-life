/**
 * Personal Life OS - Google Apps Script Backend (รุ่นล็อกความปลอดภัยด้วย Secret Key)
 * เชื่อมต่อ Web App เข้ากับ Google Sheets, Google Drive และ Google Calendar
 *
 * วิธีตั้งค่า/อัปเดต:
 * 1. เปลี่ยนค่า API_SECRET_KEY ด้านล่างให้เป็นรหัสลับส่วนตัวของคุณเอง (เช่น 'MySecret2026!@#')
 * 2. กด Save แล้วไปที่ Deploy > Manage deployments > กดรูปดินสอแก้ไข > เลือก Version: "New version" > กด Deploy
 * 3. นำรหัสลับเดียวกันนี้ไปกรอกในหน้า "เชื่อมต่อ Google" บนเว็บแอปของคุณ (บันทึกครั้งเดียวต่ออุปกรณ์)
 */

// *** สำคัญมาก: เปลี่ยนรหัสลับด้านล่างนี้เป็นรหัสส่วนตัวของคุณก่อนกด Deploy ***
const API_SECRET_KEY = 'ตั้งรหัสลับของคุณตรงนี้';

const CONFIG = {
  // เว้นว่างไว้ได้เลยเมื่อเปิด Apps Script จากเมนู Extensions > Apps Script ในไฟล์ Google Sheet ของคุณ
  SPREADSHEET_ID: '',
  // เว้นว่างไว้ได้เลย ระบบจะค้นหาโฟลเดอร์ "LifeOS_Uploads" ใน Google Drive ของคุณอัตโนมัติ
  DRIVE_ROOT_FOLDER_ID: '',
  DRIVE_ROOT_FOLDER_NAME: 'LifeOS_Uploads'
};

const SHEET_SCHEMAS = {
  Payments_Rules: ['id', 'title', 'amount', 'dueDay', 'mode', 'totalMonths', 'startYm', 'category', 'note', 'updatedAt'],
  Payments_Status: ['key', 'ruleId', 'ym', 'installmentNo', 'paid', 'paidAt', 'amountPaid', 'slipDriveUrl', 'slipFileName'],
  Transactions: ['id', 'date', 'type', 'category', 'itemName', 'amount', 'note', 'receiptDriveUrl', 'receiptFileName', 'createdAt'],
  Maintenance: ['id', 'title', 'category', 'lastDoneDate', 'intervalMonths', 'nextDueDate', 'cost', 'note', 'calendarEventId', 'updatedAt'],
  Discipline_Rules: ['id', 'title', 'freqType', 'dayOfWeek', 'intervalWeeks', 'anchorDate', 'specificDate', 'category', 'active'],
  Discipline_Logs: ['key', 'ruleId', 'title', 'date', 'status', 'failReason', 'updatedAt'],
  Meal_MonthlyPlan: ['ym', 'dayNo', 'breakfastId', 'lunchId', 'dinnerId', 'snackId', 'totalKcal', 'totalProtein'],
  Custom_Recipes: ['id', 'name', 'mealType', 'kcal', 'protein', 'carbs', 'fat', 'freshJson', 'veggiesJson', 'seasoningsJson', 'stepsJson']
};

function isAuthorized(providedKey) {
  if (!API_SECRET_KEY || API_SECRET_KEY === 'ตั้งรหัสลับของคุณตรงนี้') {
    return false;
  }
  return String(providedKey || '') === String(API_SECRET_KEY);
}

function doGet(e) {
  const action = e && e.parameter ? e.parameter.action : '';
  if (action === 'ping') {
    return jsonResponse({ ok: true, protected: true, message: 'Life OS Protected Endpoint Ready' });
  }
  return jsonResponse({
    ok: true,
    protected: true,
    message: 'Personal Life OS API (Protected by Secret Key)'
  });
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents || '{}');

    // ตรวจสอบรหัสลับ (Secret Key) ทุกคำสั่ง 100%
    if (!isAuthorized(body.secretKey)) {
      return jsonResponse({
        ok: false,
        authError: true,
        error: 'รหัสลับ (Secret Key) ไม่ถูกต้อง หรือยังไม่ได้เปลี่ยนค่าเริ่มต้น API_SECRET_KEY ใน Code.gs'
      });
    }

    const action = body.action || 'syncAll';

    if (action === 'uploadImage') {
      const uploaded = saveBase64ToDrive(
        body.base64Data,
        body.fileName || ('upload_' + Date.now() + '.jpg'),
        body.folderType || 'Slips',
        body.customFolderId || ''
      );
      return jsonResponse({ ok: true, fileUrl: uploaded.url, fileId: uploaded.id, viewUrl: uploaded.viewUrl });
    }

    if (action === 'syncCalendar') {
      const results = syncMaintenanceToCalendar(body.items || [], body.spreadsheetId || '');
      return jsonResponse({ ok: true, synced: results });
    }

    if (action === 'syncAll') {
      const result = syncFullState(body.payload || {}, body.spreadsheetId || '', body.driveFolderId || '');
      return jsonResponse({ ok: true, result: result });
    }

    if (action === 'loadAll') {
      return jsonResponse({ ok: true, data: loadAllFromSheets(body.spreadsheetId || '') });
    }

    return jsonResponse({ ok: false, error: 'ไม่รู้จักคำสั่ง action: ' + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.toString() });
  }
}

function getOrCreateSpreadsheet(customId) {
  const targetId = customId || CONFIG.SPREADSHEET_ID;
  if (targetId) {
    return SpreadsheetApp.openById(targetId);
  }
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;

  const props = PropertiesService.getScriptProperties();
  const savedId = props.getProperty('LIFE_OS_SHEET_ID');
  if (savedId) {
    try {
      return SpreadsheetApp.openById(savedId);
    } catch (e) {}
  }
  const created = SpreadsheetApp.create('Personal Life OS Database');
  props.setProperty('LIFE_OS_SHEET_ID', created.getId());
  return created;
}

function ensureSheetWithHeaders(ss, sheetName, headers) {
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length)
      .setFontWeight('bold')
      .setBackground('#0f766e')
      .setFontColor('#ffffff');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function writeRowsToSheet(ss, sheetName, rows) {
  const headers = SHEET_SCHEMAS[sheetName];
  const sheet = ensureSheetWithHeaders(ss, sheetName, headers);
  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, headers.length).clearContent();
  }
  if (!rows || rows.length === 0) return;
  const matrix = rows.map(function(item) {
    return headers.map(function(h) {
      const val = item[h];
      return val === undefined || val === null ? '' : val;
    });
  });
  sheet.getRange(2, 1, matrix.length, headers.length).setValues(matrix);
}

function getOrCreateSubFolder(subName, customRootId) {
  let rootFolder = null;
  const rootId = customRootId || CONFIG.DRIVE_ROOT_FOLDER_ID;
  if (rootId) {
    try {
      rootFolder = DriveApp.getFolderById(rootId);
    } catch (e) {}
  }
  if (!rootFolder) {
    const found = DriveApp.getFoldersByName(CONFIG.DRIVE_ROOT_FOLDER_NAME);
    rootFolder = found.hasNext() ? found.next() : DriveApp.createFolder(CONFIG.DRIVE_ROOT_FOLDER_NAME);
  }
  const subIter = rootFolder.getFoldersByName(subName);
  return subIter.hasNext() ? subIter.next() : rootFolder.createFolder(subName);
}

function saveBase64ToDrive(dataUri, fileName, subFolderName, customRootId) {
  if (!dataUri || dataUri.indexOf('base64,') === -1) {
    return { url: dataUri || '', id: '', viewUrl: dataUri || '' };
  }
  const parts = dataUri.split('base64,');
  const mimeMatch = parts[0].match(/data:(.*?);/);
  const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const bytes = Utilities.base64Decode(parts[1]);
  const blob = Utilities.newBlob(bytes, mimeType, fileName);
  const folder = getOrCreateSubFolder(subFolderName, customRootId);
  const file = folder.createFile(blob);
  return {
    id: file.getId(),
    url: file.getUrl(),
    viewUrl: 'https://drive.google.com/uc?export=view&id=' + file.getId()
  };
}

function syncMaintenanceToCalendar(items, customSheetId) {
  const cal = CalendarApp.getDefaultCalendar();
  const syncedItems = [];

  items.forEach(function(item) {
    if (!item.nextDueDate) return;
    const dueParts = String(item.nextDueDate).slice(0, 10).split('-');
    if (dueParts.length !== 3) return;
    const eventDate = new Date(Number(dueParts[0]), Number(dueParts[1]) - 1, Number(dueParts[2]));
    const title = '[Life OS] ถึงกำหนด: ' + item.title;
    const desc = 'หมวดหมู่: ' + (item.category || '-') +
      '\nทำครั้งล่าสุด: ' + (item.lastDoneDate || '-') +
      '\nรอบการทำซ้ำ: ทุก ' + (item.intervalMonths || '-') + ' เดือน' +
      '\nหมายเหตุ: ' + (item.note || '-');

    let event = null;
    if (item.calendarEventId) {
      try {
        event = cal.getEventById(item.calendarEventId);
      } catch (e) {
        event = null;
      }
    }
    if (event) {
      event.setTitle(title);
      event.setDescription(desc);
      event.setAllDayDate(eventDate);
    } else {
      event = cal.createAllDayEvent(title, eventDate, { description: desc });
      event.removeAllReminders();
      event.addPopupReminder(24 * 60);
      event.addPopupReminder(7 * 24 * 60);
    }
    item.calendarEventId = event.getId();
    syncedItems.push({ id: item.id, calendarEventId: item.calendarEventId, nextDueDate: item.nextDueDate });
  });

  if (items.length > 0) {
    const ss = getOrCreateSpreadsheet(customSheetId);
    writeRowsToSheet(ss, 'Maintenance', items);
  }
  return syncedItems;
}

function syncFullState(payload, customSheetId, customDriveFolderId) {
  const ss = getOrCreateSpreadsheet(customSheetId);

  const paymentStatuses = [];
  const statusMap = payload.paymentStatuses || {};
  Object.keys(statusMap).forEach(function(key) {
    const st = statusMap[key];
    let slipUrl = st.slipDriveUrl || '';
    if (st.slipData && st.slipData.indexOf('data:image') === 0 && !slipUrl) {
      const up = saveBase64ToDrive(st.slipData, st.slipFileName || ('slip_' + key + '.jpg'), 'Slips', customDriveFolderId);
      slipUrl = up.url;
      st.slipDriveUrl = slipUrl;
    }
    paymentStatuses.push({
      key: key,
      ruleId: st.ruleId || '',
      ym: st.ym || '',
      installmentNo: st.installmentNo || '',
      paid: st.paid ? 'PAID' : 'UNPAID',
      paidAt: st.paidAt || '',
      amountPaid: st.amountPaid || 0,
      slipDriveUrl: slipUrl,
      slipFileName: st.slipFileName || ''
    });
  });

  const transactions = (payload.transactions || []).map(function(tx) {
    let receiptUrl = tx.receiptDriveUrl || '';
    if (tx.receiptData && tx.receiptData.indexOf('data:image') === 0 && !receiptUrl) {
      const up = saveBase64ToDrive(tx.receiptData, tx.receiptFileName || ('receipt_' + tx.id + '.jpg'), 'Receipts', customDriveFolderId);
      receiptUrl = up.url;
      tx.receiptDriveUrl = receiptUrl;
    }
    return {
      id: tx.id,
      date: tx.date,
      type: tx.type,
      category: tx.category,
      itemName: tx.itemName,
      amount: tx.amount,
      note: tx.note || '',
      receiptDriveUrl: receiptUrl,
      receiptFileName: tx.receiptFileName || '',
      createdAt: tx.createdAt || ''
    };
  });

  const maintenance = payload.maintenance || [];
  const syncedCal = syncMaintenanceToCalendar(maintenance, customSheetId);

  writeRowsToSheet(ss, 'Payments_Rules', payload.paymentRules || []);
  writeRowsToSheet(ss, 'Payments_Status', paymentStatuses);
  writeRowsToSheet(ss, 'Transactions', transactions);
  writeRowsToSheet(ss, 'Maintenance', maintenance);
  writeRowsToSheet(ss, 'Discipline_Rules', payload.disciplineRules || []);

  const discLogs = [];
  const logMap = payload.disciplineLogs || {};
  Object.keys(logMap).forEach(function(k) {
    const l = logMap[k];
    discLogs.push({
      key: k,
      ruleId: l.ruleId || '',
      title: l.title || '',
      date: l.date || '',
      status: l.status || '',
      failReason: l.failReason || '',
      updatedAt: l.updatedAt || ''
    });
  });
  writeRowsToSheet(ss, 'Discipline_Logs', discLogs);

  if (payload.mealPlanRows) {
    writeRowsToSheet(ss, 'Meal_MonthlyPlan', payload.mealPlanRows);
  }
  if (payload.customRecipes) {
    writeRowsToSheet(ss, 'Custom_Recipes', payload.customRecipes.map(function(r) {
      return {
        id: r.id,
        name: r.name,
        mealType: r.mealType || 'main',
        kcal: r.kcal,
        protein: r.protein,
        carbs: r.carbs,
        fat: r.fat,
        freshJson: JSON.stringify(r.fresh || []),
        veggiesJson: JSON.stringify(r.veggies || []),
        seasoningsJson: JSON.stringify(r.seasonings || []),
        stepsJson: JSON.stringify(r.steps || [])
      };
    }));
  }

  return {
    paymentStatusesSynced: paymentStatuses.length,
    transactionsSynced: transactions.length,
    calendarEventsSynced: syncedCal.length,
    syncedAt: new Date().toISOString()
  };
}

function loadAllFromSheets(customSheetId) {
  const ss = getOrCreateSpreadsheet(customSheetId);
  const out = {};
  Object.keys(SHEET_SCHEMAS).forEach(function(sheetName) {
    const sheet = ss.getSheetByName(sheetName);
    if (!sheet || sheet.getLastRow() < 2) {
      out[sheetName] = [];
      return;
    }
    const headers = SHEET_SCHEMAS[sheetName];
    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, headers.length).getValues();
    out[sheetName] = data.map(function(row) {
      const obj = {};
      headers.forEach(function(h, idx) {
        obj[h] = row[idx];
      });
      return obj;
    });
  });
  return out;
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
