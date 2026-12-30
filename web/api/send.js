const nodemailer = require('nodemailer');
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({error:'Method not allowed'});
  const {sender, password, senderName, recipient, subject, body} = req.body || {};
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (![sender, password, recipient, subject, body, senderName].every(v => typeof v === 'string') || !email.test(sender) || !email.test(recipient) || /[\r\n]/.test(subject) || senderName.length > 100 || subject.length > 300 || body.length > 30000 || password.length > 100) return res.status(400).json({error:'Please check the sender, recipient and message fields.'});
  if (recipient.toLowerCase().endsWith('@example.com')) return res.status(400).json({error:'Replace the sample email address before sending.'});
  try {
    const transport = nodemailer.createTransport({host:'smtp.gmail.com',port:465,secure:true,auth:{user:sender,pass:password.replace(/\s/g,'')},connectionTimeout:15000, socketTimeout:20000});
    await transport.sendMail({from:{name:senderName,address:sender},to:recipient,subject,text:body});
    return res.status(200).json({ok:true});
  } catch (_) { return res.status(502).json({error:'Could not confirm delivery. Check your Gmail settings and Sent folder before retrying.'}); }
};
