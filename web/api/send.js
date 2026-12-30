const nodemailer = require('nodemailer');
const STYLES = {
  rose: {background:'#f5f1f2', border:'#eadfe2', accent:'#d9a3b4', text:'#302830', font:'Arial,Helvetica,sans-serif'},
  ocean: {background:'#eef3f7', border:'#d5e2eb', accent:'#4e7d9a', text:'#203b4a', font:'Arial,Helvetica,sans-serif'},
  forest: {background:'#eef4ef', border:'#d6e4d7', accent:'#668a70', text:'#253d2a', font:'Arial,Helvetica,sans-serif'},
  classic: {background:'#f5f2eb', border:'#e5ddce', accent:'#9e8767', text:'#3a3025', font:'Georgia,Times New Roman,serif'}
};
function renderHtml(body, template) {
  const style = STYLES[template];
  const escaped = body.replace(/[&<>"']/g, ch => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[ch]));
  const message = escaped.replace(/\r\n|\r|\n/g, '<br>');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;padding:0;background-color:${style.background}"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:${style.background}"><tr><td align="center" style="padding:32px 16px"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:600px;background-color:#ffffff;border:1px solid ${style.border}"><tr><td style="height:5px;background-color:${style.accent};font-size:0;line-height:0">&nbsp;</td></tr><tr><td style="padding:36px 32px;font-family:${style.font};font-size:16px;line-height:1.75;color:${style.text};overflow-wrap:break-word">${message}</td></tr></table></td></tr></table></body></html>`;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({error:'Method not allowed'});
  const {sender, password, senderName, recipient, subject, body, attachment = null, template = 'rose'} = req.body || {};
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (![sender, password, recipient, subject, body, senderName].every(v => typeof v === 'string') || !email.test(sender) || !email.test(recipient) || /[\r\n]/.test(subject) || senderName.length > 100 || subject.length > 300 || body.length > 30000 || password.length > 100) return res.status(400).json({error:'Please check the sender, recipient and message fields.'});
  if (typeof template !== 'string' || !Object.hasOwn(STYLES, template)) return res.status(400).json({error:'Please select a valid email template.'});
  if (recipient.toLowerCase().endsWith('@example.com')) return res.status(400).json({error:'Replace the sample email address before sending.'});
  let attachments = [];
  if (attachment !== null) {
    if (!attachment || typeof attachment !== 'object' || typeof attachment.name !== 'string' || typeof attachment.data !== 'string' || !attachment.name || attachment.name.length > 180 || /[\r\n\/\\]/.test(attachment.name) || attachment.data.length > 2796204 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(attachment.data)) return res.status(400).json({error:'Invalid attachment. Choose one file up to 2 MB.'});
    const bytes = Buffer.from(attachment.data, 'base64');
    if (!bytes.length || bytes.length > 2 * 1024 * 1024) return res.status(400).json({error:'Attachment must be between 1 byte and 2 MB.'});
    attachments = [{filename: attachment.name, content: bytes, contentType:'application/octet-stream'}];
  }
  try {
    const transport = nodemailer.createTransport({host:'smtp.gmail.com',port:465,secure:true,auth:{user:sender,pass:password.replace(/\s/g,'')},connectionTimeout:15000, socketTimeout:20000});
    await transport.sendMail({from:{name:senderName,address:sender},to:recipient,subject,text:body,html:renderHtml(body,template),attachments});
    return res.status(200).json({ok:true});
  } catch (_) { return res.status(502).json({error:'Could not confirm delivery. Check your Gmail settings and Sent folder before retrying.'}); }
};

