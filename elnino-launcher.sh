#!/usr/bin/env bash
# ──────────────────────────────────────────────────────────
# ElNino Auto-Start Launcher (for the HOST computer)
# ──────────────────────────────────────────────────────────
# This script keeps the ElNino DNS + HTTPS server running so
# your PS5 can re-jailbreak anytime by opening User's Guide.
#
# Usage:
#   ./elnino-launcher.sh              # start in foreground
#   ./elnino-launcher.sh --daemon     # start in background
#   ./elnino-launcher.sh --install    # install as launchd service (macOS)
#   ./elnino-launcher.sh --install-systemd  # install as systemd service (Linux)
#
# The PS5's DNS setting persists across reboots. As long as
# this server is running on your network, opening User's Guide
# on the PS5 will load the ElNino jailbreak page instantly
# (cached by the Service Worker after the first visit).
# ──────────────────────────────────────────────────────────

set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
NODE_BIN="$(readlink -f "$(command -v node)" 2>/dev/null || echo node)"

# ── Configuration ──────────────────────────────────────
# The LAN IP of this computer. Auto-detect if not set.
: "${ELNINO_IP:=$(ipconfig getifaddr en0 2>/dev/null || hostname -I 2>/dev/null | awk '{print $1}' || echo '192.168.1.100')}"
: "${ELNINO_PORT:=443}"
: "${ELNINO_DNS_PORT:=53}"
: "${ELNINO_UPSTREAM_DNS:=192.168.2.1}"
: "${ELNINO_ROOT:=$SCRIPT_DIR}"
# ────────────────────────────────────────────────────────

OPTS=(
  --ip "$ELNINO_IP"
  --port "$ELNINO_PORT"
  --dns-port "$ELNINO_DNS_PORT"
  --upstream "$ELNINO_UPSTREAM_DNS"
  --root "$ELNINO_ROOT"
)

log() { echo "[elnino-launcher] $(date '+%H:%M:%S') $*"; }

case "${1:-}" in
  --daemon|-d)
    log "Starting ElNino server in background (IP=$ELNINO_IP)..."
    log "PS5 DNS should be set to: $ELNINO_IP"
    nohup sudo "$NODE_BIN" "$SCRIPT_DIR/tools/host.js" "${OPTS[@]}" > /tmp/elnino.log 2>&1 &
    PID=$!
    echo "$PID" > /tmp/elnino.pid
    log "Server PID: $PID (logs: /tmp/elnino.log)"
    log "To stop: kill $(cat /tmp/elnino.pid)"
    ;;

  --install)
    # macOS LaunchDaemon (runs as root, starts at boot).
    # Requires sudo to write to /Library/LaunchDaemons.
    PLIST="/Library/LaunchDaemons/com.elnino.jailbreak.plist"
    TMP_PLIST="/tmp/com.elnino.jailbreak.plist"
    cat > "$TMP_PLIST" << PLISTEOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN"
  "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>com.elnino.jailbreak</string>
  <key>ProgramArguments</key>
  <array>
    <string>$NODE_BIN</string>
    <string>$SCRIPT_DIR/tools/host.js</string>
    <string>--ip</string>
    <string>$ELNINO_IP</string>
    <string>--port</string>
    <string>$ELNINO_PORT</string>
    <string>--dns-port</string>
    <string>$ELNINO_DNS_PORT</string>
    <string>--upstream</string>
    <string>$ELNINO_UPSTREAM_DNS</string>
    <string>--root</string>
    <string>$ELNINO_ROOT</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>UserName</key>
  <string>root</string>
  <key>StandardOutPath</key>
  <string>/tmp/elnino.log</string>
  <key>StandardErrorPath</key>
  <string>/tmp/elnino.log</string>
</dict>
</plist>
PLISTEOF
    sudo mv "$TMP_PLIST" "$PLIST"
    sudo launchctl load "$PLIST" 2>/dev/null || true
    log "Installed system LaunchDaemon. Server auto-starts on boot."
    log "PS5 DNS should be set to: $ELNINO_IP"
    log "To uninstall: sudo launchctl unload $PLIST && sudo rm $PLIST"
    ;;

  --install-systemd)
    # Linux systemd service
    SERVICE="/etc/systemd/system/elnino.service"
    cat > /tmp/elnino.service << SERVICEEOF
[Unit]
Description=ElNino PS5 Jailbreak DNS + HTTPS Server
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
ExecStart=$NODE_BIN $SCRIPT_DIR/tools/host.js --ip $ELNINO_IP --port $ELNINO_PORT --dns-port $ELNINO_DNS_PORT --upstream $ELNINO_UPSTREAM_DNS --root $ELNINO_ROOT
Restart=always
RestartSec=5
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
SERVICEEOF
    sudo mv /tmp/elnino.service "$SERVICE"
    sudo systemctl daemon-reload
    sudo systemctl enable elnino
    sudo systemctl start elnino
    log "Installed systemd service. Server will auto-start on boot."
    log "PS5 DNS should be set to: $ELNINO_IP"
    log "To uninstall: sudo systemctl stop elnino && sudo systemctl disable elnino && sudo rm $SERVICE"
    ;;

  --help|-h)
    echo "ElNino Auto-Start Launcher"
    echo ""
    echo "Usage: $0 [--daemon|--install|--install-systemd|--help]"
    echo ""
    echo "  (no flag)         Start server in foreground"
    echo "  --daemon, -d      Start server in background"
    echo "  --install         Install as macOS launchd service (auto-start on boot)"
    echo "  --install-systemd Install as Linux systemd service (auto-start on boot)"
    echo ""
    echo "Environment variables:"
    echo "  ELNINO_IP           LAN IP of this computer (default: auto-detect)"
    echo "  ELNINO_PORT         HTTPS port (default: 443)"
    echo "  ELNINO_DNS_PORT     DNS port (default: 53)"
    echo "  ELNINO_UPSTREAM_DNS Upstream DNS server (default: 192.168.2.1)"
    ;;

  *)
    log "Starting ElNino server (IP=$ELNINO_IP)..."
    log "PS5 DNS should be set to: $ELNINO_IP"
    log "Press Ctrl+C to stop."
    exec sudo "$NODE_BIN" "$SCRIPT_DIR/tools/host.js" "${OPTS[@]}"
    ;;
esac
