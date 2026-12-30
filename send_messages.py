import argparse
import csv
import getpass
import json
import os
import smtplib
import ssl
import time
from datetime import datetime
from email.message import EmailMessage
from email.headerregistry import Address
from pathlib import Path

BASE = Path(__file__).resolve().parent


def path(value):
    p = Path(value)
    return p if p.is_absolute() else BASE / p


def load_people(filename):
    with path(filename).open(encoding='utf-8-sig', newline='') as f:
        reader = csv.DictReader(f)
        if not reader.fieldnames:
            raise ValueError('CSV is empty or has no headers')
        headers = {h.strip().lower(): h for h in reader.fieldnames if h}
        name_col = next((headers[x] for x in ('full name', 'name', 'student name', 'participant name') if x in headers), None)
        email_col = next((headers[x] for x in ('gmail', 'email', 'email id', 'registered gmail id', 'your gmail id') if x in headers), None)
        if not name_col or not email_col:
            raise ValueError('CSV must contain a Name/Full Name and Email/Gmail column')
        people = []
        for row_number, row in enumerate(reader, 2):
            name = ' '.join((row.get(name_col) or '').split())
            email = (row.get(email_col) or '').strip().lower()
            if not name and not email:
                continue
            if not name or email.count('@') != 1 or any(c.isspace() for c in email):
                raise ValueError(f'Invalid name or email on CSV row {row_number}')
            people.append((name, email))
        if not people:
            raise ValueError('No recipients found in CSV')
        return people


def format_message(config, name, email):
    values = {'name': name, 'email': email}
    try:
        subject = config['email']['subject'].format_map(values)
        body = config['email']['body_text'].format_map(values)
    except (KeyError, ValueError) as e:
        raise ValueError(f'Invalid message template: {e}. Use {{name}} or {{email}}; use {{{{ and }}}} for literal braces.') from e
    if not subject.strip() or not body.strip() or '\n' in subject or '\r' in subject:
        raise ValueError('Subject and message must be nonempty; subject must be one line')
    return subject, body


def logged(log):
    if not log.exists() or not log.stat().st_size:
        return set()
    with log.open(encoding='utf-8-sig', newline='') as f:
        return {(r.get('Email') or '').strip().lower() for r in csv.DictReader(f)}


def record(log, index, name, email):
    exists = log.exists() and log.stat().st_size > 0
    with log.open('a', encoding='utf-8', newline='') as f:
        w = csv.writer(f)
        if not exists:
            w.writerow(['Index', 'Full Name', 'Email', 'Timestamp'])
        w.writerow([index, name, email, datetime.now().astimezone().isoformat(timespec='seconds')])


def main():
    parser = argparse.ArgumentParser(description='Personalised plain-text email sender')
    parser.add_argument('--config', default='config.json')
    parser.add_argument('--csv', help='Override recipient CSV path')
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument('--preview', action='store_true', help='Preview messages without sending (default)')
    modes.add_argument('--send', action='store_true', help='Send messages via Gmail SMTP')
    args = parser.parse_args()
    with path(args.config).open(encoding='utf-8-sig') as f:
        cfg = json.load(f)
    data, email_cfg = cfg['data'], cfg['email']
    people = load_people(args.csv or data['csv_file'])
    start = int(data.get('start_from_person', 1))
    limit = int(data.get('max_people', 0))
    delay = float(email_cfg.get('delay_between_emails_sec', 3))
    if start < 1 or limit < 0 or delay < 0:
        raise ValueError('start_from_person must be at least 1; max_people and delay must be nonnegative')
    selected = list(enumerate(people, 1))[start-1:]
    if limit:
        selected = selected[:limit]
    # Validate all templates before connecting or sending anything.
    rendered = [(i, name, email, *format_message(cfg, name, email)) for i, (name, email) in selected]
    if not rendered:
        print('No recipients selected.')
        return
    if not args.send:
        for i, name, email, subject, body in rendered:
            print(f'\n--- Recipient {i}: {name} <{email}> ---\nSubject: {subject}\n\n{body}')
        print(f'\nPreviewed {len(rendered)} message(s). Nothing was sent.')
        return
    log = path(data.get('sent_log_file', 'sent_messages.csv'))
    sent = logged(log)
    pending = [r for r in rendered if r[2] not in sent and not r[2].endswith('@example.com')]
    print(f'{len(rendered)} selected; {len(pending)} eligible before duplicate checks. Previously sent and example.com addresses are skipped.')
    if not pending:
        return
    sender = str(email_cfg.get('sender_email', '')).strip()
    if not sender or '@' not in sender:
        raise ValueError('Set email.sender_email in config.json')
    password = os.environ.get('GMAIL_APP_PASSWORD') or getpass.getpass('Gmail app password (input hidden): ')
    password = password.replace(' ', '').strip()
    if not password:
        raise ValueError('App password is empty')
    with smtplib.SMTP_SSL(email_cfg.get('smtp_host', 'smtp.gmail.com'), int(email_cfg.get('smtp_port', 465)), context=ssl.create_default_context(), timeout=30) as server:
        server.login(sender, password)
        count = 0
        for i, name, recipient, subject, body in pending:
            if recipient in sent:
                print(f'Skipping duplicate: {recipient}')
                continue
            msg = EmailMessage()
            msg['From'] = Address(display_name=str(email_cfg.get('sender_name', '')).strip(), addr_spec=sender)
            msg['To'] = recipient
            msg['Subject'] = subject
            msg.set_content(body)
            try:
                server.send_message(msg)
            except (smtplib.SMTPException, OSError) as e:
                print(f'Sending stopped at {recipient}: {e}. Delivery may be uncertain; check Sent mail before retrying.')
                return
            try:
                record(log, i, name, recipient)
            except OSError as e:
                print(f'Sent to {recipient} but could not update log: {e}. Check Sent mail and log before retrying.')
                return
            sent.add(recipient)
            count += 1
            print(f'Sent [{i}]: {name} <{recipient}>')
            if delay:
                time.sleep(delay)
        print(f'Finished: {count} message(s) sent.')


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, KeyError, json.JSONDecodeError, smtplib.SMTPException) as exc:
        print(f'Error: {exc}')
        raise SystemExit(1)
