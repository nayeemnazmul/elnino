//#region Errors
window.onerror = function (message, source, line, column, error) {
  var msg = message;

  if (error && error.stack) {
    msg += '\n' + error.stack;
  } else {
    msg += '\n@' + source + ':' + line + ':' + column;
  }

  // logger may not be initialised yet if core.js failed to load.
  // Fall back to dumping the error into the #console <pre> directly
  // so the user can at least see what went wrong.
  if (typeof logger !== 'undefined' && logger.error) {
    logger.error(msg);
  } else {
    try {
      var el = document.getElementById('console');
      if (el) {
        el.textContent += '[-] ' + msg + '\n';
        var banner = document.getElementById('restart-banner');
        if (banner) banner.hidden = false;
      }
    } catch (ignore) {}
  }
  return true;
};

window.onunhandledrejection = function (event) {
  var err = event.reason;
  var msg = err && err.message ? err.message : String(err);

  if (err && err.stack) {
    msg += '\n' + err.stack;
  }

  if (typeof logger !== 'undefined' && logger.error) {
    logger.error(msg);
  } else {
    try {
      var el = document.getElementById('console');
      if (el) {
        el.textContent += '[-] ' + msg + '\n';
        var banner = document.getElementById('restart-banner');
        if (banner) banner.hidden = false;
      }
    } catch (ignore) {}
  }
};
//#endregion

//#region Loader
const LOAD_TIMEOUT_MS = 15000;
// BUILD_VERSION replaces Date.now() for cache busting. The browser caches
// assets keyed on this version, so re-jailbreaking after reboot loads
// everything instantly from cache. Increment when exploit code changes.
const BUILD_VERSION = '1.0.0';
const CACHE_TAG = BUILD_VERSION;

// Base URL for the rest of the src/ chain. Derived from where main.js itself
// was loaded from, so if index.html fell back to the GitHub Pages copy of
// main.js, its dependencies are pulled from the same origin rather than from
// the (possibly broken) host the page is served on.
const CHAIN_BASE = (function () {
  const self = document.currentScript && document.currentScript.src;
  // Strip the trailing "src/main.js" (and any query string) to get the root
  // that contains the src/ directory.
  const m = self && self.match(/^(.*\/)src\/main\.js(?:\?.*)?$/);
  return m ? m[1] : '';
})();

function load_script(src) {
  if (CHAIN_BASE && src.indexOf('://') === -1) {
    src = CHAIN_BASE + src;
  }
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`Timeout loading script: ${src}`));
    }, LOAD_TIMEOUT_MS);

    function cleanup() {
      clearTimeout(timer);
      script.onload = null;
      script.onerror = null;
      script.remove();
    }

    script.src = src.includes('?') ? src : `${src}?v=${CACHE_TAG}`;
    script.onload = () => {
      cleanup();
      resolve();
    };
    script.onerror = () => {
      cleanup();
      reject(new Error(`Failed to load script: ${src}`));
    };

    document.head.appendChild(script);
  });
}
//#endregion

//#region Bootstrap
async function main() {
  await load_script('src/core.js');
  logger.init();

  version.init();

  await load_script('src/firmware/supported.js');

  if (version.console !== 5) throw new Error(`Unsupported console ${version.console}`);

  // Autodetect firmware, show it under the brand, and gate on the supported list.
  const fw_supported =
    typeof SUPPORTED_FIRMWARES !== 'undefined' && SUPPORTED_FIRMWARES.indexOf(FW_VERSION) !== -1;
  show_firmware(FW_VERSION, fw_supported);

  if (!fw_supported) {
    const list =
      typeof SUPPORTED_FIRMWARES !== 'undefined' ? SUPPORTED_FIRMWARES.join(', ') : '(none)';
    logger.info(`Firmware ${FW_VERSION} is not supported by ElNino.`);
    logger.info(`Supported firmwares: ${list}.`);
    set_status('Unsupported firmware');
    return;
  }

  logger.info(`Detected PS5 firmware ${FW_VERSION} — supported.`);

  await load_script(`src/firmware/offsets/${FW_VERSION}.js`);
  if (typeof OFFSETS === 'undefined' || OFFSETS.firmware !== FW_VERSION) {
    throw new Error(`Offsets do not match firmware ${FW_VERSION}`);
  }
  if (OFFSETS.calibrated === false) {
    logger.info(`offsets: placeholder values for ${FW_VERSION}`);
  }
  await load_script(`src/firmware/calibration/${FW_VERSION}.js`);
  if (typeof GEOMETRY === 'undefined' || GEOMETRY.firmware !== FW_VERSION) {
    throw new Error(`Calibration does not match firmware ${FW_VERSION}`);
  }
  if (!GEOMETRY.calibrated) {
    logger.info(`geometry: placeholder values for ${FW_VERSION}`);
  }
  await load_script('src/firmware/impl.js');
  await load_script('src/webkit/arw.js');
  const bootScript = /(?:\?|&)(?:full|debug|slow)=1\b/.test(window.location.search)
 ? 'src/native/boot.original.js'
 : 'src/native/boot.fast.js';
 await load_script(bootScript);
  await load_script('src/native/rop.js');
  await load_script('src/native/call.js');
  await load_script('src/native/arena.js');
  await load_script('src/userland.js');
  await load_script('src/webkit/fontranges-entry.js');

  // Pre-flight: if the kernel exploit already ran (e.g. after a WebKit process
  // restart without a full PS5 reboot), elfldr may still be on :9021. Check
  // via the native is_jailbroken() which does a raw socket connect.
  try {
    if (typeof is_jailbroken === 'function' && is_jailbroken()) {
      logger.info('');
      logger.info('=== Jailbreak already active — elfldr detected on port 9021 ===');
      logger.info('Skipping exploit chain. Loading Payload Manager...');
      show_success();
      set_status('Active');
      show_rejb_info();
      auto_load_payload_manager();
      return;
    }
  } catch (ignore_preflight) {
    // Pre-flight check failed — proceed with the full exploit chain.
  }

  const result = await fontranges_main();

  if (!result.ok) {
    logger.error(`verdict: ${result.verdict}`);
    return;
  }

  show_success();
  logger.info(`pid = ${result.verdict}`);

  // Write persistence helper files to /data/elnino/ on the PS5.
  // These files help homebrew apps find the exploit page and provide
  // a local launcher. (Note: /data/ may be tmpfs and not survive reboot.)
  try {
    await load_script('payloads/persistence.js');
  } catch (e) {
    // Persistence helper is optional — jailbreak succeeded regardless.
    if (typeof logger !== 'undefined' && logger.info) {
      logger.info('[persistence] helper not loaded: ' + ((e && e.message) || e));
    }
  }

  // Chain is done and elfldr is up on 127.0.0.1:9021. Auto-load the Payload
  // Manager the same way the working button does: a TOP-LEVEL NAVIGATION to
  // elfldr's ?uri endpoint (NOT XHR -- a navigation to http://127.0.0.1 is not
  // mixed-content-blocked, so this works from https/GitHub too). elfldr
  // downloads + spawns pldmgr itself. We wait a moment so elfldr has bound 9021.
  show_rejb_info();
  setTimeout(function () { auto_load_payload_manager(); }, 3000);
}

// Shows the re-jailbreak info bar so the user knows the one-click flow
// for the next reboot: Settings → User's Guide → page auto-loads.
function show_rejb_info() {
  try {
    var bar = document.getElementById('rejb-bar');
    if (bar) bar.hidden = false;
  } catch (ignore) {}
}

// Navigates to elfldr to auto-load the Payload Manager.
function auto_load_payload_manager() {
  try {
    // NOTE: must be an UNCOMPRESSED host. GitHub Pages (and many CDNs) gzip
    // this .elf (Content-Encoding: gzip), which elfldr's sceHttp fetch cannot
    // handle -- it mallocs Content-Length (the COMPRESSED size) and reads gzip
    // bytes, so the ELF is corrupt/truncated. raw.githubusercontent.com serves
    // it raw: application/octet-stream, real Content-Length, no gzip, 200 direct
    // (no redirect). Change the owner/repo/branch here if you fork or rename.
    const pmUrl = 'https://raw.githubusercontent.com/BreadJS/elnino/main/payloads/pldmgr_v0.6.6.elf';
    const dest = 'http://127.0.0.1:9021/?uri=' + encodeURIComponent(pmUrl);
    logger.info('');
    logger.info('=== Jailbreak complete — loading PS5 Payload Manager v0.6.6 now… ===');
    logger.info('via elfldr: ' + dest);
    logger.info('');
    logger.info('After next reboot: open Settings → User\'s Guide to re-jailbreak.');
    try { window.location.href = dest; } catch (e) {}
  } catch (e) {
    logger.error('pldmgr autoload: ' + ((e && e.message) || e));
  }
}
//#endregion

//#region Firmware UI
// Shows the autodetected firmware under the brand line and colours it by support.
function show_firmware(fw, supported) {
  try {
    const el = document.getElementById('fw-detect');
    if (!el) return;
    el.textContent = `PS5 firmware ${fw} — ${supported ? 'supported' : 'not supported'}`;
    el.classList.remove('fw-ok', 'fw-bad');
    el.classList.add(supported ? 'fw-ok' : 'fw-bad');
    el.hidden = false;
  } catch (ignore) {}
}

// Updates the console status pill (e.g. "Ready" -> "Unsupported firmware").
function set_status(text) {
  try {
    const t = document.getElementById('status-text');
    if (t) t.textContent = text;
  } catch (ignore) {}
}

// Shown once when the chain succeeds: a success banner at the bottom (the green
// twin of the red restart banner) telling the user the jailbreak is done.
function show_success() {
  try {
    const el = document.getElementById('success-banner');
    if (el) {
      el.innerHTML =
        '\uD83C\uDFC4 <strong>Jailbreak complete!</strong> ElNino rode the wave all the way in &mdash; your PS5 is yours now. Go have some fun. \uD83E\uDD19';
      el.hidden = false;
    }
    set_status('Jailbroken');
  } catch (ignore) {}
}
//#endregion

main().catch(function (error) {
  var msg = (error && error.stack) || error;
  if (typeof logger !== 'undefined' && logger.error) {
    logger.error(msg);
  } else {
    try {
      var el = document.getElementById('console');
      if (el) {
        el.textContent += '[-] ' + String(msg) + '\n';
        var banner = document.getElementById('restart-banner');
        if (banner) banner.hidden = false;
      }
    } catch (ignore) {}
  }
});
