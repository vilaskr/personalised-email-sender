# Personalised Email Sender

**Send thoughtful, personalised emails to a list of recipients—one message at a time.**

A lightweight Python tool that reads names and email addresses from a CSV, fills in your message template, and sends plain-text emails through Gmail. Preview every message first and keep track of successful sends.

---

## Features

- **Personalised messages** — add each recipient’s name or email to the subject and body.
- **CSV input** — use a simple spreadsheet export with name and email columns.
- **Preview before sending** — review the full batch without sending anything.
- **Individual delivery** — each person receives their own email.
- **Sent log** — skip addresses already recorded as sent when you resume a batch.
- **Simple setup** — uses Python’s standard library; no extra packages required.

## Letterflow web app

The `web/` folder contains the Vercel-hosted Letterflow interface. Upload a CSV with name, email and optional extra columns; column names become placeholders such as `{college}` and `{event}` (spaces become underscores). Choose an email style and optionally attach one file up to 2 MB to every email, including test emails.

Send a test to yourself before starting a campaign. Campaign status and recipient names and addresses are stored in the same browser so you can resume; passwords and attachment contents are not saved. After a reload, provide the same CSV, message, sender, style and attachment. If delivery was interrupted, check Gmail Sent mail and explicitly mark the uncertain recipient as sent or not sent before continuing. Clearing browser storage loses the saved progress. Do not use this on a shared browser if recipient information should remain private.

The web app uses Gmail SMTP and your app password is sent to the deployment for each email. Only use a deployment you trust. An accepted send does not guarantee inbox delivery.

## Python sender requirements

- Python 3 installed on your computer.
- A Gmail account with two-step verification and a Gmail app password for sending. You can preview without one.

## Quick start

### 1. Get the project

Download the repository as a ZIP and extract it, or clone it:

```bash
git clone https://github.com/vilaskr/personalised-email-sender.git
cd personalised-email-sender
```

### 2. Add your recipients

Open `participants.csv` and replace the sample entry with your contacts:

```csv
Full Name,Gmail
Aarav Sharma,aarav@example.com
Priya Rao,priya@example.com
```

The sender also accepts common alternatives such as `Name` and `Email` for the column headers. Addresses ending in `@example.com` are skipped when sending.

### 3. Write your message

Open `config.json` and edit the sender details, subject and message. For example:

```json
"sender_name": "Your Name",
"sender_email": "your-address@gmail.com",
"subject": "A message for {name}",
"body_text": "Hi {name},\n\nThank you for joining us!\n\nBest regards,\nYour Name"
```

Use `{name}` or `{email}` in the subject or body. In JSON, `\n` creates a new line; use `{{` and `}}` for literal braces. Keep the rest of the config intact.

### 4. Preview the emails

Open Command Prompt in the project folder and run:

```bash
py send_messages.py --preview
```

Check the recipient, subject and message for each person. Running `py send_messages.py` without an option also previews the batch.

### 5. Send when ready

```bash
py send_messages.py --send
```

Enter your Gmail app password when prompted. It is hidden as you type and is not saved by the script. Alternatively, set the `GMAIL_APP_PASSWORD` environment variable before running the command.

> **Keep credentials private.** Do not put your app password in the config file or commit it to GitHub.

## Configuration

| Setting | Purpose |
| --- | --- |
| `data.csv_file` | Recipient CSV path; defaults to `participants.csv`. |
| `data.sent_log_file` | File used to record successful sends. |
| `data.start_from_person` | First recipient to select, starting from 1. |
| `data.max_people` | Maximum recipients to select from the starting point; `0` selects all remaining recipients. |
| `email.sender_name` / `email.sender_email` | Name and Gmail address shown as the sender. |
| `email.subject` / `email.body_text` | Editable message templates. |
| `email.delay_between_emails_sec` | Pause after each successful send, in seconds. |

Use a different recipient file or configuration when needed:

```bash
py send_messages.py --csv another-list.csv --preview
py send_messages.py --config another-config.json --preview
```

Paths in the config and command options are resolved relative to the script folder unless they are absolute.

## Sending another batch

Successful sends are recorded in `sent_messages.csv` by default. Running the sender again with the same log skips addresses already recorded there. To send a new campaign to the same recipients, set `sent_log_file` to a new filename in your config.

If a connection fails during sending, delivery may be uncertain. Check Gmail’s Sent folder and the log before retrying to avoid duplicates.

## Privacy and responsible use

`config.json` and `participants.csv` are tracked by Git so you can edit them directly. Keep your personal edits local and do not commit or push recipient details or other private information. The default sent log is ignored by Git; if you use a different log filename, keep it out of version control too. Gmail sending limits apply; send messages only to people who expect them.
