# ElNino

A PS5 WebKit jailbreak chain for firmware **14.42**, **14.40**, **14.23**, **14.22**, **14.20**, **14.10** and **14.00**, by **BreadJS**, **Ascend** & **GK1899**.

Open the page in the PS5 browser and the chain runs automatically — all output
shows live in the on-screen **Logs** panel. It runs on any plain static/HTTPS
host (network telemetry is off by default); just make sure `elfldr.elf` is
served at the site root.

## Quick Start

1. On your PS5, go to **Settings → Network → Set Up Internet Connection**, edit
   your connection, and set the **Primary DNS** to **`45.56.67.85`**. Leave the
   **Secondary DNS** empty.
2. Open the **User's Guide** from Settings — with the DNS set, this opens the
   browser.
3. In that browser, go to **`https://breadjs.github.io/elnino/`** (or the patched fork at **`https://nayeemnazmul.github.io/elnino/`**). The chain
   starts on its own — watch the Logs panel.

## Re-Jailbreaking After Reboot

The jailbreak does **not** survive a full power-cycle (PS5 secure boot prevents
kernel-level persistence). However, re-jailbreaking is fast and simple:

1. **Your DNS setting persists across reboots** — you only set it once.
2. After reboot, open **Settings → User's Guide**. The browser opens and loads
   the ElNino page automatically via the DNS redirect.
3. The page detects your firmware and runs the exploit chain. Thanks to
   **Service Worker caching**, all assets load instantly from local cache
   after the first visit — no network delay.
4. If the jailbreak is already active (e.g. after Rest Mode resume), the page
   detects it and skips the exploit chain entirely.

> **Tip:** Put your PS5 in **Rest Mode** instead of powering off. The jailbreak
> survives Rest Mode — elfldr keeps running on port 9021.

### Hosting Your Own Server (Recommended)

Run your own DNS + HTTPS server for maximum speed and reliability:

```bash
# Start the server (requires Node.js and sudo for privileged ports)
./elnino-launcher.sh

# Or install as a system service that auto-starts on boot:
./elnino-launcher.sh --install          # macOS (LaunchDaemon)
./elnino-launcher.sh --install-systemd  # Linux (systemd)
```

Then set your PS5 DNS to your computer's LAN IP instead of `45.56.67.85`.

### How the Caching Works

| Feature | What it does |
|---------|-------------|
| **Service Worker** | Caches all exploit assets on first visit. Subsequent loads are instant — even offline. |
| **Version-based cache keys** | Assets are cached with `?v=BUILD_VERSION` instead of `?v=Date.now()`. The browser keeps them until the version changes. |
| **Jailbreak detection** | Before running the exploit chain, the page checks if elfldr is already on port 9021. If yes, it skips straight to the Payload Manager. |
| **PWA manifest** | Enables "Add to Home Screen" on supported browsers for one-tap access. |

### Files Written to PS5 `/data/`

After a successful jailbreak, ElNino writes helper files to `/data/elnino/`:

| File | Purpose |
|------|---------|
| `launcher.html` | Local redirect page — homebrew apps can open this to trigger re-jailbreak |
| `config.ini` | Configuration for homebrew launchers (exploit URL, elfldr port, etc.) |
| `rejb` | Marker file indicating a previous jailbreak |

> **Note:** `/data/` may be a temporary filesystem and **not survive reboot**.
> These files are primarily for homebrew interop during the current session.

## Supported firmware

| Firmware | Status |
| :------: | :----- |
| 14.42    | 🟢 Supported |
| 14.40    | 🟢 Supported |
| 14.23    | 🟢 Supported |
| 14.22    | 🟢 Supported |
| 14.20    | 🟢 Supported |
| 14.10    | 🟢 Supported |
| 14.00    | 🟢 Supported |

## Credits

- **BreadJS**, **Ascend** & **GK1899** — authors
- **SSN (Jaden Miller)** — gave us userland R/W
- **TFujiwara** — gave NaN subscription for GLM 5.3
- **discodrew** — for using Claude subscription
- **UnknownLabs community** — thanks for the ride and the fun calls

## PR Credits

- **n13ldo** — small fixes for 14.00 support
- **siddhi ^^** — 14.40 and 14.42 support
