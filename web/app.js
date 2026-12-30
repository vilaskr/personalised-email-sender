const $ = id => document.getElementById(id);
const STORAGE_KEY = 'letterflow.campaign.v1';
const MAX_ATTACHMENT = 2 * 1024 * 1024;
let people = [], fields = ['name', 'email'], busy = false, campaign = null;

function csvRows(input) {
  input = input.replace(/^\uFEFF/, '');
  const rows = []; let row = [], field = '', quoted = false;
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (quoted) {
      if (c === '"' && input[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"' && field === '') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && input[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (quoted) throw Error('Unclosed quotation mark in CSV.');
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim()));
}
function keyFor(header) { return header.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, ''); }
function render(text, person) { return text.replace(/\{([a-zA-Z][a-zA-Z0-9_]*)\}/g, (match, key) => Object.hasOwn(person, key.toLowerCase()) ? person[key.toLowerCase()] : match); }
function selectedStyle() { return document.querySelector('input[name="template"]:checked').value; }
function preview() {
  $('mailTemplate').dataset.template = selectedStyle();
  const p = people[0] || {name:'Your recipient', email:'recipient@example.com'};
  $('previewTo').textContent = p.name + '  ·  ' + p.email;
  $('previewSubject').textContent = render($('subject').value, p);
  $('previewBody').textContent = render($('body').value, p);
  $('count').textContent = people.length + ' recipient' + (people.length === 1 ? '' : 's');
  $('fields').textContent = 'Available fields: ' + fields.map(k => '{' + k + '}').join(', ');
}
function setBusy(value) {
  busy = value;
  for (const id of ['send','testSend','csv','attachment','sender','senderName','password','subject','body','testEmail','resetCampaign','markSent','retryUncertain']) $(id).disabled = value;
  for (const input of document.querySelectorAll('input[name="template"]')) input.disabled = value;
}
function readCampaign() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return null;
    const value = JSON.parse(raw);
    if (!value || value.version !== 1 || !Array.isArray(value.recipients)) throw Error('Invalid campaign');
    return value;
  } catch (_) { throw Error('Cannot read saved campaign progress. Sending is blocked to prevent duplicates.'); }
}
function persist() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(campaign)); }
  catch (_) { throw Error('Cannot save campaign progress in this browser. Sending has stopped; check browser storage.'); }
}
function refreshRecovery() {
  const item = campaign && campaign.recipients.find(p => p.status === 'sending' || p.status === 'uncertain');
  $('recovery').hidden = !item;
  $('resetCampaign').hidden = !campaign;
  $('download').hidden = !campaign;
  if (item) $('recoveryText').textContent = 'Delivery to ' + item.email + ' is unconfirmed. Check Gmail Sent mail, then mark it as sent or not sent before continuing.';
  if (campaign && !item) {
    const sent = campaign.recipients.filter(p => p.status === 'sent').length;
    $('progress').textContent = 'Saved campaign: ' + sent + ' of ' + campaign.recipients.length + ' confirmed. Reload the same CSV, message, sender, style and attachment to resume.';
  }
}
async function digest(data) {
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash), x => x.toString(16).padStart(2,'0')).join('');
}
async function prepareAttachment() {
  const file = $('attachment').files[0];
  if (!file) return null;
  if (!file.size || file.size > MAX_ATTACHMENT) throw Error('Choose one attachment between 1 byte and 2 MB.');
  if (file.name.length > 180 || /[\r\n/\\]/.test(file.name)) throw Error('Choose an attachment with a valid filename.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return {name:file.name, data:btoa(binary), hash:await digest(bytes)};
}
async function settings(requireRecipients = true) {
  const sender = $('sender').value.trim().toLowerCase(), password = $('password').value, senderName = $('senderName').value.trim(), subject = $('subject').value, body = $('body').value, template = selectedStyle();
  if ((requireRecipients && !people.length) || !sender || !password || !senderName || !subject.trim() || !body.trim()) throw Error('Add recipients, message and Gmail details first.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sender) || /[\r\n]/.test(subject)) throw Error('Check your sender address and subject.');
  const unknown = [...(subject + '\n' + body).matchAll(/\{([a-zA-Z][a-zA-Z0-9_]*)\}/g)].map(m=>m[1].toLowerCase()).filter(k=>!fields.includes(k));
  if (unknown.length) throw Error('Unknown fields: ' + [...new Set(unknown)].map(k=>'{'+k+'}').join(', ') + '. Add matching CSV columns or remove them.');
  const attachment = await prepareAttachment();
  return {sender,password,senderName,subject,body,template,attachment};
}
async function fingerprint(s) {
  const data = JSON.stringify({sender:s.sender,senderName:s.senderName,subject:s.subject,body:s.body,template:s.template,attachment:s.attachment && {name:s.attachment.name,hash:s.attachment.hash},people});
  return digest(new TextEncoder().encode(data));
}
async function deliver(s, p, recipient) {
  const attachment = s.attachment ? {name:s.attachment.name,data:s.attachment.data} : null;
  const response = await fetch('/api/send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sender:s.sender,password:s.password,senderName:s.senderName,recipient,subject:render(s.subject,p),body:render(s.body,p),template:s.template,attachment})});
  let result; try { result = await response.json(); } catch (_) { throw Error('The server returned an unexpected response; delivery could not be confirmed.'); }
  if (!response.ok) throw Error(result.error || 'Delivery could not be confirmed.');
}
$('csv').addEventListener('change', async e => {
  people = []; fields = ['name','email'];
  try {
    const file = e.target.files[0]; if (!file) { preview(); return; }
    if (file.size > 2 * 1024 * 1024) throw Error('CSV must be smaller than 2 MB.');
    const rows = csvRows(await file.text()); if (!rows.length) throw Error('The CSV is empty.');
    const raw = rows.shift(), headers = raw.map(keyFor);
    if (headers.some(x=>!x || !/^[a-z][a-z0-9_]*$/.test(x))) throw Error('Column names must contain letters or numbers and begin with a letter.');
    if (new Set(headers).size !== headers.length) throw Error('CSV column names must be unique after replacing spaces with underscores.');
    const n = headers.findIndex(x=>['name','full_name','student_name','participant_name'].includes(x));
    const m = headers.findIndex(x=>['gmail','email','email_id','registered_gmail_id','your_gmail_id'].includes(x));
    if (n < 0 || m < 0) throw Error('Add Name or Full Name and Gmail or Email columns.');
    const seen = new Set();
    for (const [i,r] of rows.entries()) {
      const name = (r[n] || '').trim(), email = (r[m] || '').trim().toLowerCase();
      if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw Error('Check name and email on data row ' + (i+1) + '.');
      if (seen.has(email)) continue;
      const person = Object.create(null); headers.forEach((h,j)=>{person[h]=(r[j] || '').trim();}); person.name=name; person.email=email;
      people.push(person); seen.add(email);
    }
    if (!people.length) throw Error('No recipients found.');
    fields = [...new Set(['name','email',...headers])];
    $('recipients').textContent = people.length + ' unique recipients ready · ' + file.name;
  } catch (err) { people = []; fields=['name','email']; $('recipients').textContent = err.message; }
  preview();
});
$('attachment').addEventListener('change',()=>{const f=$('attachment').files[0];$('attachmentInfo').textContent=f ? f.name+' · '+(f.size/1024/1024).toFixed(2)+' MB. Attached to every email, including tests.' : 'One file is attached to every email, including test emails. Files are not saved for recovery.';});
for (const id of ['subject','body']) $(id).addEventListener('input',preview);
for (const input of document.querySelectorAll('input[name="template"]')) input.addEventListener('change',preview);
$('testSend').addEventListener('click',async()=>{
  if (busy) return;
  try {
    const destination=$('testEmail').value.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(destination)) throw Error('Enter a valid test email address.');
    const s=await settings(); const p=people[0];
    if (!confirm('Send a test email to '+destination+' using '+p.name+' as the sample recipient?')) return;
    setBusy(true); $('progress').textContent='Sending test email…';
    await deliver(s,p,destination); $('progress').textContent='Test email accepted for '+destination+'. Check the inbox and spam folder.';
  } catch (err) { $('progress').textContent=err.message+' Check Sent mail if delivery was attempted.'; }
  finally { setBusy(false); }
});
$('send').addEventListener('click',async()=>{
  if (busy) return;
  if (!navigator.locks) { $('progress').textContent='This browser cannot safely prevent simultaneous campaigns. Use an up-to-date browser with Web Locks support.'; return; }
  setBusy(true);
  try {
    await navigator.locks.request('letterflow-campaign-send',{ifAvailable:true},async lock=>{
      if (!lock) throw Error('Another Letterflow tab is sending. Wait for it to finish.');
      const s=await settings(); const id=await fingerprint(s);
      campaign=readCampaign();
      if (campaign && campaign.id !== id) throw Error('A different campaign is saved. Download its report and choose “Start a new campaign” before changing the list, message, sender, style or attachment.');
      if (campaign && campaign.recipients.some(p=>p.status==='sending'||p.status==='uncertain')) { refreshRecovery(); throw Error('Review the unconfirmed email below before continuing.'); }
      const count=campaign ? campaign.recipients.filter(p=>p.status==='pending').length : people.length;
      if (!count) { $('progress').textContent='All recipients in this campaign are already confirmed as sent.'; return; }
      if (!confirm('Send '+count+' individual emails from '+s.sender+'?')) return;
      if (!campaign) { campaign={version:1,id,recipients:people.map(p=>({name:p.name,email:p.email,status:'pending'}))}; persist(); }
      for (let i=0;i<people.length;i++) {
        const entry=campaign.recipients[i]; if (entry.status==='sent') continue;
        entry.status='sending'; persist(); $('progress').textContent='Sending '+(i+1)+' of '+people.length+'…';
        try { await deliver(s,people[i],people[i].email); entry.status='sent'; persist(); }
        catch(err) { entry.status='uncertain'; try { persist(); } catch (_) {} refreshRecovery(); throw Error('Delivery to '+entry.email+' is unconfirmed. Check Gmail Sent mail before choosing what to do.'); }
        await new Promise(resolve=>setTimeout(resolve,1000));
      }
      $('progress').textContent='All '+people.length+' messages accepted. Download your report for your records.';
    });
  } catch (err) { $('progress').textContent=err.message; }
  finally { $('password').value=''; setBusy(false); if (campaign) { $('download').hidden=false; $('resetCampaign').hidden=false; } }
});
$('markSent').addEventListener('click',()=>withCampaignLock(()=>resolveUncertain('sent')));
$('retryUncertain').addEventListener('click',()=>withCampaignLock(()=>resolveUncertain('pending')));
async function withCampaignLock(action) {
  if (!navigator.locks) { $('progress').textContent='This browser cannot safely coordinate campaign changes.'; return; }
  try { await navigator.locks.request('letterflow-campaign-send',{ifAvailable:true},async lock=>{if (!lock) throw Error('Another Letterflow tab is sending. Wait for it to finish.'); await action();}); }
  catch(err) { $('progress').textContent=err.message; }
}
function resolveUncertain(status) {
  campaign=readCampaign(); const p=campaign && campaign.recipients.find(x=>x.status==='sending'||x.status==='uncertain'); if (!p) {refreshRecovery();return;}
  const prompt=status==='sent' ? 'Have you confirmed in Gmail Sent mail that '+p.email+' was sent? Mark it as sent?' : 'Have you checked Gmail Sent mail and confirmed '+p.email+' was not sent? Mark it for retry?';
  if (!confirm(prompt)) return;
  try {p.status=status;persist();refreshRecovery();} catch(err){$('progress').textContent=err.message;}
}
$('resetCampaign').addEventListener('click',()=>withCampaignLock(()=>{if(!confirm('Clear the saved campaign and its report from this browser? A new campaign can send to these recipients again.'))return;try{localStorage.removeItem(STORAGE_KEY);campaign=null;$('recovery').hidden=true;$('resetCampaign').hidden=true;$('download').hidden=true;$('progress').textContent='Campaign cleared. Ready to start a new campaign.';}catch(_){$('progress').textContent='Could not clear saved campaign.';}}));
$('download').addEventListener('click',()=>{campaign=readCampaign();if(!campaign)return;const q=s=>{let v=String(s);if(/^[\s\t\r]*[=+\-@]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"';};const data='Name,Email,Status\r\n'+campaign.recipients.map(p=>[p.name,p.email,p.status==='sending'?'uncertain':p.status].map(q).join(',')).join('\r\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:'text/csv;charset=utf-8'}));a.download='letterflow-send-report.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);});
try { campaign=readCampaign(); refreshRecovery(); } catch(err) { $('progress').textContent=err.message; } preview();
