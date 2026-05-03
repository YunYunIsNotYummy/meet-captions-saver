# Chrome Web Store Submission Notes

## Single purpose

Meet Captions Saver captures visible live captions on Google Meet and lets the user download them locally as TXT or JSON after the meeting.

## Short description

Capture Google Meet live captions and export them locally after the meeting.

## Detailed description

Meet Captions Saver helps users save visible live captions from Google Meet sessions. After the user enables captions in Meet and starts capture from the extension popup, the extension stores caption entries locally in the browser with timestamps and speaker labels when available. The user can then export the saved captions as TXT or JSON. No remote server is used for caption storage or processing.

## Permission justifications

### storage

The extension stores captured caption text, timestamps, and meeting metadata locally in Chrome so the user can review and download the transcript after the meeting.

### downloads

The extension uses the downloads permission so the user can export saved caption data as TXT or JSON files.

### activeTab

The extension uses activeTab to interact with the current tab when the user opens the extension popup and starts or stops capture on an active Google Meet page.

### host permission

The extension requires access to `https://meet.google.com/*` so its content script can read visible caption text displayed inside Google Meet while the meeting is running.

## Data disclosure summary

- Data collected: visible caption text, timestamps, meeting URL, meeting title, inferred speaker label when present
- Processing location: local browser storage only
- Data sharing: none
- Sale of data: none
- Remote transmission: none
