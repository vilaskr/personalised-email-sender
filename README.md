# personalised-email-sender
A Python tool for sending personalised text emails from a CSV file, with editable message templates, previews, and a sent log.

Send personalised plain-text emails individually from a CSV file using Gmail SMTP.

## Windows setup

1. Install Python 3.
2. Copy `config.example.json` to `config.json` and edit your sender details, subject and message. Use `{name}` or `{email}` to personalise. Use `\n` for new lines in JSON and `{{` or `}}` for literal braces.
3. Copy `participants.example.csv` to `participants.csv` and add recipients. Your existing CSV with `Full Name,Gmail` headers works.
4. Open Command Prompt in the folder and run `py send_messages.py --preview` to review the messages.
5. When ready, run `py send_messages.py --send`. Enter your Gmail app password when prompted; it is not saved. Gmail app passwords require two-step verification. Alternatively set `GMAIL_APP_PASSWORD` in your environment.

No additional Python packages are needed. Running without arguments previews.

## Options and logs

- `start_from_person` is 1-based. `max_people` limits selected recipients from that point; 0 means all.
- `--csv PATH` selects another CSV file.
- Successfully sent addresses are recorded in `sent_messages.csv` and skipped on subsequent runs. For another campaign, choose a new log filename.
- Example addresses at `example.com` are skipped when sending.
- If sending fails, delivery can be uncertain. Check Gmail Sent mail and the log before retrying.
- Gmail sending limits apply. Send only to people who expect your messages.

Your real config, recipient CSV and default sent log are ignored by Git. Keep credentials out of configuration files and version control.
