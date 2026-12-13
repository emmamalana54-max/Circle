/**
 * Circle mail sender. Paste into a project at https://script.google.com
 * Project Settings -> Script Properties: add MAIL_SECRET (same value as GOOGLE_APPS_SCRIPT_SECRET).
 */
function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents);
    var secret = PropertiesService.getScriptProperties().getProperty('MAIL_SECRET');
    if (!secret || body.secret !== secret) return reply({ ok: false, error: 'unauthorized' });
    if (!body.to || !body.subject || !body.text || !body.html) return reply({ ok: false, error: 'missing fields' });
    if (/[,;]/.test(body.to)) return reply({ ok: false, error: 'one recipient only' });

    MailApp.sendEmail({ to: body.to, subject: body.subject, body: body.text, htmlBody: body.html, name: 'Circle' });
    return reply({ ok: true });
  } catch (err) {
    return reply({ ok: false, error: String(err) });
  }
}

function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

/** Run once from the editor to grant the send-mail permission; it emails you a test. */
function authorize() {
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'Circle mail test', 'The mail script can send.');
}
