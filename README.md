# TE Work Tracker

A lightweight, cross-platform desktop time tracker. Pick an assigned task, press **play**,
and the app records your working time, pauses automatically when you step away, and
captures periodic screenshots. All data stays on your computer.

> **Status: prototype (v0.1).** Timers, idle detection and screenshots run on the device.
> Sign-in uses sample accounts and there is no server yet: projects and tasks are sample data and manual time
> requests are not sent anywhere (see [Roadmap](#roadmap)).

## Features

| Feature | Details |
|---|---|
| Assigned tasks | Tasks are grouped under the company folder (shown only when a task in it is assigned) and projects, each of which opens and closes. Users cannot create or edit them |
| Sign-in | Prototype sign-in with sample accounts, shown on the sign-in screen, and a forgot password screen. No server yet |
| Idle pause | Pauses after 10 seconds without input (a testing value; the product default is 5 minutes); resumes only on a mouse click or key press |
| Screenshots | One image per screen, on Start and then every 10 minutes while the timer runs |
| Today's timeline | Tracked time in project colours, approved manual, requested and not tracked time |
| This week | Tracked and approved manual time for each day, in the full-size window |
| Full-size window | Sidebar, today, the week and manual time, with the timer and projects on the right |
| Manual time | Pick a free slot, give a reason and submit for approval; pending entries can be withdrawn |
| Active window | While the timer runs, shows the application and window title in use |
| Widget window | Resizable, with a mini view and keep on top. The button shows the status: green to start, red while tracking, amber when paused. Follows the system light or dark theme |
| Account menu | **Refresh data** syncs at once; **Log out** stops the timer, syncs and signs out. A sync also runs every 10 minutes, when the connection returns and when the app opens. There is no server yet, so nothing is sent |
| Idle notice | A desktop notification each time the timer pauses for idle, removed when it resumes |
| Offline notice | A desktop notification when the computer has been offline for 10 seconds. Tracking continues |
| Local storage | Time, requests and screenshots are stored on the device only |

The idle limit, screenshot interval and working hours (09:00 to 18:00) are company settings.
This build uses their default values, except the idle limit, which is shortened for testing.

## Installation

**[Download the latest release](https://github.com/manmath-commits/time-tracker/releases/latest)** and pick the
one file for your system under **Assets**. No sign-in or unzipping is needed.

| System | File |
|---|---|
| Windows 10/11 | `TE-Work-Tracker-Setup-*.exe` (or `TE-Work-Tracker-Portable-*.exe`, which runs without installing) |
| Mac with Apple chip | `TE-Work-Tracker-*-mac-arm64.dmg` |
| Mac with Intel chip | `TE-Work-Tracker-*-mac-x64.dmg` |
| Linux | `TE-Work-Tracker-*.AppImage` or `.deb` |

> These builds are **not signed**, so your system will warn you or block them. Only follow the steps
> below for a file you downloaded from this repository. On a work computer, ask your IT team first.

### Windows

**If Windows shows "Windows protected your PC" (SmartScreen, Windows 10 and many Windows 11 PCs)**

1. Run the Setup file.
2. Choose **More info**, then **Run anyway**.

**If Windows 11 blocks it with no "Run anyway" button (Smart App Control)**

Smart App Control cannot allow a single app. To install, it has to be turned off:

1. Open **Windows Security → App & browser control → Smart App Control settings**.
2. Select **Off**.
3. Run the Setup file again.

> **Warning:** this lowers protection for **every** app on the computer, not only this one. Depending
> on your Windows version, you may not be able to turn it on again without resetting Windows, so
> check that before you switch it off. If you can turn it on again, the tracker may then be blocked
> from opening. If you are not comfortable with this, do not install on that computer.

After installing, open **TE Work Tracker** from the Desktop shortcut or the Start menu.

### macOS

Needs macOS 13 or newer. Because the build is not signed with an Apple certificate, macOS may not show
the idle and offline notifications.

1. Open the `.dmg` and drag **TE Work Tracker** into Applications.
2. Open it. macOS will say it cannot verify the developer. Close that message.
3. Open **System Settings → Privacy & Security**, scroll down and choose **Open Anyway**.
   On older macOS versions you can instead right-click the app → **Open** → **Open**.
4. If macOS says the app is damaged, run this in Terminal, then open it again:
   `xattr -cr "/Applications/TE Work Tracker.app"`
5. In **Privacy & Security**, allow **Screen Recording** (for screenshots) and **Accessibility**
   (for click detection; window titles need Screen Recording only), then restart the app.

Do not turn off Gatekeeper for the whole computer. The steps above allow only this app.

### Linux

```bash
# screenshot and window tools (on KDE install spectacle instead of gnome-screenshot)
sudo apt install -y x11-utils gnome-screenshot

# AppImage: no installation needed
chmod +x TE-Work-Tracker-*.AppImage
./TE-Work-Tracker-*.AppImage

# or install the .deb
sudo apt install ./TE-Work-Tracker-*.deb
```

If the AppImage does not start on Ubuntu 22.04 or newer, install FUSE:
`sudo apt install libfuse2` (`libfuse2t64` on 24.04 and newer).

### Linux notes

- **X11 sessions:** all features work.
- **Wayland sessions (GNOME):** idle detection uses GNOME's idle monitor and screenshots use
  `gnome-screenshot`, which avoids a share prompt on every capture. Active-window detection is not
  available, and any input resumes the timer.

### Signing in

This is a prototype without a server. Use the sample account shown on the sign-in screen.

## Usage

1. Sign in, then choose a task under **Projects**.
2. Press the green **play** button. The timer runs and screenshots are taken at the set interval.
3. After 10 seconds without input the timer pauses and the button turns amber. Click or press any key to resume.
4. Press the red **stop** button to save the session. Today's timeline updates.
5. Use **+ Add time** for work the tracker did not record.
6. Use **Open screenshots folder** to view captured images.

## Platform support

| Capability | Windows | macOS | Linux (X11) | Linux (Wayland) |
|---|---|---|---|---|
| Screenshots | Yes | Yes (permission) | Yes | Yes (with `gnome-screenshot`) |
| Idle detection | Yes | Yes | Yes | GNOME only |
| Active window | Yes | Yes (permission) | Yes (`xprop`) | No |

## Development

Requires Node.js 22.12 or newer.

```bash
npm install
npm start          # run from source
npm test           # check the time and manual entry rules
npm run dist       # build installers for the current OS into dist/
```

Installers must be built on their target OS. The **Build installers** GitHub Actions
workflow builds all three: open **Actions → Build installers → Run workflow**, or push a
tag such as `v0.1.0`.
Each run also publishes the installers as a release.

### Project layout

| Path | Purpose |
|---|---|
| `src/main/` | Main process: `window`, `capture` (screenshots), `activity` (idle, clicks, active window), `security` |
| `src/preload.js` | The only bridge between the main process and the page |
| `src/renderer/` | The page: `index.html`, `app.css` and logo |
| `src/renderer/js/` | `main` (entry), `tracker`, `auth`, `sync`, `state`, `notifications` |
| `src/renderer/js/views/` | One file for each part of the screen |
| `src/renderer/js/lib/` | Time and record rules with no screen access, covered by `test/` |
| `src/renderer/js/data/sample.js` | Sample accounts and tasks, to be replaced by the server |
| `build/` | App icon and the packaging step |
| `.github/workflows/build.yml` | Cross-platform installer build |

## Security

- The page runs sandboxed with a strict content policy and no direct access to the system.
- It cannot navigate away, open windows or use web permissions other than notifications.
- Installed builds have no developer tools and do not start with a debugger attached.
- **Limits of this prototype:** sign-in is checked on the computer, and time records and screenshots are
  stored there unencrypted. A user can change them. A server must check sign-in, roles and time before
  this is used for real work.

## Privacy

Screenshots and time data are stored only in the application's local data folder and are
never uploaded. Anyone deploying this to employees should publish a clear monitoring policy
and comply with applicable data-protection law.

## Roadmap

- Sign-in with company platform accounts
- Projects, assigned tasks and tracker settings from the platform
- Sync of time entries, screenshots and manual requests
- Screenshot blur
- Signed installers (Windows certificate, Apple notarization)

## License

Proprietary. All rights reserved.
