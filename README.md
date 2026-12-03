# Time Tracker

A lightweight, cross-platform desktop time tracker. Pick an assigned task, press **Start**,
and the app records your working time, pauses automatically when you step away, and
captures periodic screenshots. All data stays on your computer.

> **Status: prototype (v0.1).** Timers, idle detection and screenshots run on the device.
> There is no sign-in or server yet: projects and tasks are sample data and manual time
> requests are not sent anywhere (see [Roadmap](#roadmap)).

## Features

| Feature | Details |
|---|---|
| Assigned tasks | Tasks are grouped under projects, including a company default project. Users cannot create or edit them |
| Idle pause | Pauses after 5 minutes without input; resumes only on a mouse click or key press |
| Screenshots | One image per screen, on Start and then every 10 minutes while the timer runs |
| Today's timeline | Tracked, approved manual, requested and not tracked time |
| Manual time | For any past date: pick a free slot, give a reason and submit for approval; pending entries can be withdrawn |
| Active window | Shows the application and window title currently in use |
| Local storage | Time, requests and screenshots are stored on the device only |

The idle limit, screenshot interval and working hours (09:00 to 18:00) are company settings.
This build uses their default values.

## Installation

Download the installer for your system from the **Actions → Build installers → Artifacts**
section of this repository.

| System | File | Notes |
|---|---|---|
| Windows 10/11 | `TimeTracker-Setup-*.exe` or `TimeTracker-Portable-*.exe` | Choose **More info → Run anyway** on the SmartScreen warning (unsigned build) |
| macOS (Apple Silicon and Intel) | `TimeTracker-*-mac-*.dmg` | Drag to Applications, then right-click → **Open** on first launch |
| Linux | `TimeTracker-*.AppImage` or `.deb` | See [Linux notes](#linux-notes) |

### macOS setup

1. Open the `.dmg` and drag **Time Tracker Test** into Applications.
2. First launch: right-click the app → **Open** → **Open**.
   If macOS reports the app as damaged, run:
   `xattr -cr "/Applications/Time Tracker Test.app"`
3. Open **System Settings → Privacy & Security** and enable **Screen Recording**
   (and **Accessibility** for window titles) for the app, then restart it.

### Linux notes

```bash
sudo apt install -y x11-utils gnome-screenshot   # KDE: install spectacle instead
chmod +x TimeTracker-*.AppImage && ./TimeTracker-*.AppImage
```

- **X11 sessions:** all features work.
- **Wayland sessions (GNOME):** idle detection uses GNOME's idle monitor and screenshots
  use `gnome-screenshot`, which avoids a share prompt on every capture. Active-window
  detection is not available on Wayland.

## Usage

1. Choose a task under **My tasks**.
2. Press **Start**. The timer runs and screenshots are taken at the set interval.
3. After 5 minutes without input the timer pauses. Click or press any key to resume.
4. Press **Stop** to save the session. Today's timeline updates.
5. Use **+ Add missed time** for work the tracker did not record.
6. Use **Open screenshots folder** to view captured images.

## Platform support

| Capability | Windows | macOS | Linux (X11) | Linux (Wayland) |
|---|---|---|---|---|
| Screenshots | Yes | Yes (permission) | Yes | Yes (with `gnome-screenshot`) |
| Idle detection | Yes | Yes | Yes | GNOME only |
| Active window | Yes | Yes (permission) | Yes (`xprop`) | No |

## Development

Requires Node.js 18 or newer.

```bash
npm install
npm start          # run from source
npm run dist       # build installers for the current OS into dist/
```

Installers must be built on their target OS. The **Build installers** GitHub Actions
workflow builds all three: open **Actions → Build installers → Run workflow**, or push a
tag such as `v0.1.0`.

### Project layout

| File | Purpose |
|---|---|
| `main.js` | Main process: screenshots, idle detection, active window, file storage |
| `preload.js` | Secure bridge between the main process and the UI |
| `index.html`, `app.css` | User interface |
| `renderer.js` | Timer, idle, timeline and manual time logic |
| `.github/workflows/build.yml` | Cross-platform installer build |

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
