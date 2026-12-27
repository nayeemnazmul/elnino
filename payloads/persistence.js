// ElNino Persistence Helper
// ==========================
// This script is loaded AFTER a successful jailbreak (when elfldr is running
// on port 9021). It writes helper files to /data/ that make re-jailbreaking
// easier and enable other homebrew to find the exploit page.
//
// What it does:
//   1. Creates /data/elnino/ directory
//   2. Writes /data/elnino/launcher.html — a local page that redirects to
//      the ElNino exploit. Homebrew apps can open this to re-jailbreak.
//   3. Writes /data/elnino/config.ini — configuration for homebrew launchers
//   4. Writes /data/elnino/rejb — a marker file indicating the PS5 was
//      previously jailbroken (useful for diagnostics)
//
// NOTE: /data/ may be tmpfs (does not survive reboot). These files are
// useful during the current session for homebrew interop. For cold-boot
// persistence, use the DNS + User's Guide flow described in the README.

(function () {
  'use strict';

  // Only run if we have filesystem access (post-jailbreak).
  if (typeof write_file !== 'function') {
    if (typeof logger !== 'undefined' && logger.info) {
      logger.info('[persistence] write_file not available — skipping /data/ setup');
    }
    return;
  }

  var BASE = '/data/elnino';
  var OK = '\u2713';
  var FAIL = '\u2717';

  function log(msg) {
    if (typeof logger !== 'undefined' && logger.info) {
      logger.info('[persistence] ' + msg);
    }
  }

  // Step 1: Create the directory.
  try {
    // mkdir via syscall — mode 0x1ff = 0777
    if (typeof native_syscall === 'function' && typeof SYSCALL !== 'undefined') {
      var name = null;
      // Use arena allocation for the path string
      if (typeof alloc_string === 'function' && typeof with_arena === 'function') {
        name = with_arena(function () { return alloc_string(BASE); });
      }
      if (name) {
        var result = native_syscall(SYSCALL.mkdir, [name, 0x1ff]);
        if (result === 0n) {
          log(OK + ' Created ' + BASE);
        } else {
          // EEXIST (17) is fine — directory already exists.
          if (result === -17n || result === BigInt(-17)) {
            log(OK + ' ' + BASE + ' already exists');
          } else {
            log(FAIL + ' mkdir ' + BASE + ' failed: ' + result);
          }
        }
      }
    }
  } catch (e) {
    log(FAIL + ' mkdir error: ' + (e && e.message ? e.message : e));
  }

  // Step 2: Write the launcher page.
  // This is a minimal HTML page that redirects to the ElNino exploit.
  // Homebrew apps can open this file to trigger a re-jailbreak.
  try {
    var launcherHtml = '<!doctype html>\n' +
      '<html lang="en">\n' +
      '<head>\n' +
      '<meta charset="UTF-8" />\n' +
      '<title>ElNino Launcher</title>\n' +
      '<meta http-equiv="refresh" content="0;url=https://nayeemnazmul.github.io/elnino/" />\n' +
      '<script>window.location.href="https://nayeemnazmul.github.io/elnino/";</script>\n' +
      '</head>\n' +
      '<body>\n' +
      '<p>Launching ElNino jailbreak…</p>\n' +
      '<p><a href="https://nayeemnazmul.github.io/elnino/">Click here</a> if not redirected.</p>\n' +
      '</body>\n' +
      '</html>\n';

    write_file(BASE + '/launcher.html', launcherHtml);
    log(OK + ' Wrote ' + BASE + '/launcher.html');
  } catch (e) {
    log(FAIL + ' launcher.html: ' + (e && e.message ? e.message : e));
  }

  // Step 3: Write a config file for homebrew launchers.
  try {
    var configIni =
      '# ElNino Jailbreak Configuration\n' +
      '# Written by the ElNino persistence helper.\n' +
      '# Homebrew launchers can read this to find the exploit page.\n' +
      '\n' +
      '[elnino]\n' +
      'version=1.0.0\n' +
      'exploit_url=https://nayeemnazmul.github.io/elnino/\n' +
      'fallback_url=https://breadjs.github.io/elnino/\n' +
      'local_launcher=/data/elnino/launcher.html\n' +
      'elfldr_port=9021\n' +
      'dns_server=45.56.67.85\n' +
      'rejb_instructions=Open Settings > User Guide to re-jailbreak\n';

    write_file(BASE + '/config.ini', configIni);
    log(OK + ' Wrote ' + BASE + '/config.ini');
  } catch (e) {
    log(FAIL + ' config.ini: ' + (e && e.message ? e.message : e));
  }

  // Step 4: Write a marker file (touch equivalent).
  try {
    write_file(BASE + '/rejb', 'elnino-jailbreak-active\n');
    log(OK + ' Wrote ' + BASE + '/rejb');
  } catch (e) {
    log(FAIL + ' rejb: ' + (e && e.message ? e.message : e));
  }

  log('Persistence helper complete. Files written to ' + BASE + '/');
  log('');
  log('After reboot, open Settings → User\'s Guide to re-jailbreak.');
  log('The page loads instantly thanks to Service Worker caching.');
})();
