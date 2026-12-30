const nodemailer = require('nodemailer');
function renderHtml(body) {
  const escaped = body.replace(/[&<>"']/g, ch => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[ch]));
  const message = escaped.replace(/\r\n|\r|\n/g, '<br>');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;padding:0;background-color:#f5f1f2"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#f5f1f2"><tr><td align="center" style="padding:32px 16px"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:600px;background-color:#ffffff;border:1px solid #eadfe2"><tr><td style="height:5px;background-color:#d9a3b4;font-size:0;line-height:0">&nbsp;</td></tr><tr><td style="padding:36px 32px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.75;color:#302830;overflow-wrap:break-word">${message}</td></tr></table></td></tr></table></body></html>`;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({error:'Method not allowed'});
  const {sender, password, senderName, recipient, subject, body} = req.body || {};
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (![sender, password, recipient, subject, body, senderName].every(v => typeof v === 'string') || !email.test(sender) || !email.test(recipient) || /[\r\n]/.test(subject) || senderName.length > 100 || subject.length > 300 || body.length > 30000 || password.length > 100) return res.status(400).json({error:'Please check the sender, recipient and message fields.'});
  if (recipient.toLowerCase().endsWith('@example.com')) return res.status(400).json({error:'Replace the sample email address before sending.'});
  try {
    const transport = nodemailer.createTransport({host:'smtp.gmail.com',port:465,secure:true,auth:{user:sender,pass:password.replace(/\s/g,'')},connectionTimeout:15000, socketTimeout:20000});
    await transport.sendMail({from:{name:senderName,address:sender},to:recipient,subject,text:body,html:renderHtml(body)});
    return res.status(200).json({ok:true});
  } catch (_) { return res.status(502).json({error:'Could not confirm delivery. Check your Gmail settings and Sent folder before retrying.'}); }
};
