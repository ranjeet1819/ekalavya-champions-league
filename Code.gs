// ECL Google Sheets storage backend (legacy-compatible JSON state sync).
// Google Sheet > Extensions > Apps Script > paste > set ACCESS_KEY > run setupSheet > Deploy as Web App.
// IMPORTANT: This connector is a shared-key data-sync prototype, not an authentication server.
const ACCESS_KEY = "REPLACE-WITH-A-LONG-RANDOM-SECRET";
const TAB = "ECL_DATABASE";
function setupSheet(){const s=SpreadsheetApp.getActiveSpreadsheet();let sh=s.getSheetByName(TAB)||s.insertSheet(TAB);sh.clear();sh.getRange(1,1,1,3).setValues([["updated_at","state_json","schema_version"]]);sh.setFrozenRows(1);}
function doGet(e){const p=e.parameter||{};let out;try{if(p.action==="load"){check_(p.key);let sh=sheet_();let raw=sh.getLastRow()>1?sh.getRange(2,2).getValue():"";out={ok:true,state:raw?JSON.parse(raw):null};}else if(p.payload){let x=JSON.parse(p.payload);check_(x.key);if(x.action!=="save"||!x.state)throw new Error("Invalid request");let sh=sheet_(),row=[new Date(),JSON.stringify(x.state),2];if(sh.getLastRow()<2)sh.appendRow(row);else sh.getRange(2,1,1,3).setValues([row]);out={ok:true};}else out={ok:true,message:"ECL backend ready"};}catch(err){out={ok:false,error:String(err.message||err)}}let body=JSON.stringify(out),cb=String(p.callback||"");if(cb&&/^[A-Za-z_$][\w$]*$/.test(cb))return ContentService.createTextOutput(cb+"("+body+");").setMimeType(ContentService.MimeType.JAVASCRIPT);return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);}
function check_(k){if(!k||String(k)!==ACCESS_KEY)throw new Error("Access key mismatch");}
function sheet_(){let sh=SpreadsheetApp.getActiveSpreadsheet().getSheetByName(TAB);if(!sh)throw new Error("Run setupSheet() first");return sh;}
