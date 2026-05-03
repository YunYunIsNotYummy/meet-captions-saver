# Meet Captions Saver

Chrome extension to capture visible Google Meet live captions and download them after the meeting.

## Features

- Starts and stops caption capture from the extension popup
- Stores caption entries locally with timestamps
- Downloads the latest captured meeting as `.txt` or `.json`
- Keeps data after the meeting ends until you clear it
- Uses only local browser storage and does not send caption data to a server

## Load the extension

1. Open Chrome and go to `chrome://extensions/`
2. Turn on **Developer mode**
3. Click **Load unpacked**
4. Select the `google-meet-captions-extension` folder

## How to use

1. Join a Google Meet
2. Turn on Meet captions
3. Open the extension popup and click **Start capture**
4. When the meeting is over, open the popup again
5. Click **Download TXT** or **Download JSON**

## Prepare for Chrome Web Store upload

1. Verify the extension works from `chrome://extensions/` using **Load unpacked**
2. Remove any temporary test data by clicking **Clear data**
3. Zip the contents of the `google-meet-captions-extension` folder so `manifest.json` is at the root of the zip
4. Upload that zip file in the Chrome Web Store Developer Dashboard
5. Use the text in `STORE_SUBMISSION.md` and `PRIVACY.md` for your listing and policy pages

You can also run `package-extension.ps1` from inside the extension folder to generate a ready-to-upload zip in `dist/`.

## Included submission docs

- `STORE_SUBMISSION.md`: suggested store listing copy and permission justifications
- `PRIVACY.md`: privacy policy text you can publish as a public page
- `icons/`: required production icon assets

## Notes

- This extension captures only text that becomes visible in the Meet page while capture is enabled.
- Google Meet changes its internal DOM from time to time, so selectors may need small updates later.
- Saved data is stored in Chrome local extension storage on your machine.
