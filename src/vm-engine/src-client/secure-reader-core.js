(function(global) {
  'use strict';

  // 1. Deterministic PRNG matching Backend Java implementation
  function createPrng(seed) {
    var s = (typeof seed === 'number' ? seed : 12345678) >>> 0;
    return {
      next: function() {
        s |= 0;
        s = (s + 0x6d2b79f5) | 0;
        var t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      },
      nextInt: function(max) {
        return Math.floor(this.next() * max);
      }
    };
  }

  function generatePermutation(size, prng) {
    var perm = new Int32Array(size);
    for (var i = 0; i < size; i++) perm[i] = i;
    for (var i = size - 1; i > 0; i--) {
      var j = prng.nextInt(i + 1);
      var tmp = perm[i];
      perm[i] = perm[j];
      perm[j] = tmp;
    }
    return perm;
  }

  // 2. RFC-6234 SHA-256 implementation inside VM bytecode
  function sha256Bytes(bytes) {
    var K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];

    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];

    var len = bytes.length * 8;
    var words = [];
    for (var i = 0; i < bytes.length; i++) {
      words[i >> 2] |= bytes[i] << (24 - (i % 4) * 8);
    }
    words[len >> 5] |= 0x80 << (24 - (len % 32));
    words[(((len + 64) >> 9) << 4) + 15] = len;

    var W = new Array(64);
    for (var i = 0; i < words.length; i += 16) {
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (var t = 0; t < 64; t++) {
        if (t < 16) {
          W[t] = words[i + t] | 0;
        } else {
          var s0 = ((W[t - 15] >>> 7) | (W[t - 15] << 25)) ^ ((W[t - 15] >>> 18) | (W[t - 15] << 14)) ^ (W[t - 15] >>> 3);
          var s1 = ((W[t - 2] >>> 17) | (W[t - 2] << 15)) ^ ((W[t - 2] >>> 19) | (W[t - 2] << 13)) ^ (W[t - 2] >>> 10);
          W[t] = (W[t - 16] + s0 + W[t - 7] + s1) | 0;
        }
        var S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        var ch = (e & f) ^ ((~e) & g);
        var temp1 = (h + S1 + ch + K[t] + W[t]) | 0;
        var S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var temp2 = (S0 + maj) | 0;

        h = g;
        g = f;
        f = e;
        e = (d + temp1) | 0;
        d = c;
        c = b;
        b = a;
        a = (temp1 + temp2) | 0;
      }
      H[0] = (H[0] + a) | 0;
      H[1] = (H[1] + b) | 0;
      H[2] = (H[2] + c) | 0;
      H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0;
      H[5] = (H[5] + f) | 0;
      H[6] = (H[6] + g) | 0;
      H[7] = (H[7] + h) | 0;
    }

    var res = '';
    for (var i = 0; i < 8; i++) {
      var v = H[i];
      for (var j = 7; j >= 0; j--) {
        var nibble = (v >>> (j * 4)) & 0xf;
        res += nibble.toString(16);
      }
    }
    return res;
  }

  function utf8Bytes(str) {
    var bytes = [];
    for (var i = 0; i < str.length; i++) {
      var code = str.charCodeAt(i);
      if (code < 0x80) {
        bytes.push(code);
      } else if (code < 0x800) {
        bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
      } else if (code < 0xd800 || code >= 0xe000) {
        bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
      } else if (code < 0xdc00 && i + 1 < str.length) {
        var next = str.charCodeAt(i + 1);
        if (next >= 0xdc00 && next < 0xe000) {
          i++;
          code = 0x10000 + (((code & 0x3ff) << 10) | (next & 0x3ff));
          bytes.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 0x3f), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
        } else {
          bytes.push(0xef, 0xbf, 0xbd);
        }
      } else {
        bytes.push(0xef, 0xbf, 0xbd);
      }
    }
    return bytes;
  }

  function sha256(str) {
    return sha256Bytes(utf8Bytes(str));
  }

  // 3. Browser Fingerprinting & Bot Detection
  function collectFingerprint() {
    var components = [];
    var botScore = 0;
    var flags = [];

    // Screen info
    if (typeof screen !== 'undefined') {
      components.push('scr:' + screen.width + 'x' + screen.height + 'x' + screen.colorDepth);
    }

    // Navigator traits
    if (typeof navigator !== 'undefined') {
      components.push('ua:' + (navigator.userAgent || ''));
      components.push('lang:' + (navigator.language || ''));
      components.push('cores:' + (navigator.hardwareConcurrency || 1));
      components.push('mem:' + (navigator.deviceMemory || 'na'));
      components.push('platform:' + (navigator.platform || ''));

      // Bot checks:
      if (navigator.webdriver) {
        botScore += 60;
        flags.push('webdriver_true');
      }
      if (!navigator.languages || navigator.languages.length === 0) {
        botScore += 20;
        flags.push('no_languages');
      }
      if (navigator.plugins && navigator.plugins.length === 0 && !/mobile|android|iphone/i.test(navigator.userAgent)) {
        botScore += 15;
        flags.push('zero_plugins');
      }
    }

    // Automation globals & environment integrity detection
    if (typeof window !== 'undefined') {
      var uaStr = (typeof navigator !== 'undefined' && navigator.userAgent) ? navigator.userAgent : '';
      var isMobileUa = /mobile|android|iphone|ipad/i.test(uaStr);

      if (/HeadlessChrome|PhantomJS|Playwright|Puppeteer/i.test(uaStr)) {
        botScore += 60;
        flags.push('headless_user_agent');
      }
      if (!isMobileUa && /Chrome\//i.test(uaStr) && !/Edg\/|OPR\/|Firefox\//i.test(uaStr) && typeof window.chrome === 'undefined') {
        botScore += 25;
        flags.push('missing_window_chrome');
      }

      if (
        window.__nightmare ||
        window.callPhantom ||
        window._phantom ||
        window.__selenium_evaluate ||
        window.__playwright ||
        window.__pw_manual ||
        window.__puppeteer_evaluation_script__ ||
        window._Selenium_IDE_Recorder ||
        window.domAutomation ||
        window.domAutomationController
      ) {
        botScore += 90;
        flags.push('automation_globals');
      }
      if (window.document && (window.document.__webdriver_evaluate || window.document.__selenium_unwrapped || window.document.__fxdriver_evaluate)) {
        botScore += 90;
        flags.push('doc_webdriver');
      }

      // ChromeDriver / CDP injected $cdc_ / cdc_ marker scan
      try {
        var docKeys = window.document ? Object.keys(window.document) : [];
        for (var dk = 0; dk < docKeys.length; dk++) {
          if (/^\$?cdc_/.test(docKeys[dk])) {
            botScore += 75;
            flags.push('cdp_cdc_artifact');
            break;
          }
        }
      } catch (e) {}

      // Viewport & screen geometry anomalies
      if (window.outerWidth === 0 && window.outerHeight === 0) {
        botScore += 40;
        flags.push('zero_window');
      }
      if (
        typeof document !== 'undefined' &&
        typeof document.visibilityState === 'string' &&
        document.visibilityState === 'visible' &&
        (window.innerWidth === 0 || window.innerHeight === 0)
      ) {
        botScore += 35;
        flags.push('zero_viewport_geometry');
      }
      if (typeof screen !== 'undefined') {
        if (screen.width === 0 || screen.height === 0) {
          botScore += 40;
          flags.push('zero_screen_size');
        } else if (screen.availWidth > screen.width || screen.availHeight > screen.height) {
          botScore += 25;
          flags.push('spoofed_screen_metrics');
        }
      }
      if (typeof window.devicePixelRatio === 'number' && window.devicePixelRatio <= 0) {
        botScore += 25;
        flags.push('invalid_dpr');
      }
      if (typeof navigator !== 'undefined' && typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 0) {
        botScore += 25;
        flags.push('invalid_hardware_concurrency');
      }

      // Detect Function.prototype.toString tampering used by stealth scripts
      try {
        var fnToStr = Function.prototype.toString.call(Function.prototype.toString);
        if (fnToStr.indexOf('[native code]') === -1) {
          botScore += 40;
          flags.push('tampered_function_tostring');
        }
      } catch (e) {}

      // Extension / Monkey-patch integrity checks (Canvas APIs only; skip history.pushState
      // because Next.js App Router & nextjs-toploader legitimately wrap pushState for SPA routing)
      try {
        var canvasCtor = window.HTMLCanvasElement;
        if (canvasCtor && canvasCtor.prototype) {
          if (typeof canvasCtor.prototype.toDataURL === 'function') {
            var tduStr = Function.prototype.toString.call(canvasCtor.prototype.toDataURL);
            if (tduStr.indexOf('[native code]') === -1) {
              botScore += 35;
              flags.push('native_hook_toDataURL');
            }
          }
          if (typeof canvasCtor.prototype.toBlob === 'function') {
            var tbStr = Function.prototype.toString.call(canvasCtor.prototype.toBlob);
            if (tbStr.indexOf('[native code]') === -1) {
              botScore += 35;
              flags.push('native_hook_toBlob');
            }
          }
        }
      } catch (e) {}

      try {
        var ctx2dCtor = window.CanvasRenderingContext2D;
        if (ctx2dCtor && ctx2dCtor.prototype) {
          if (typeof ctx2dCtor.prototype.putImageData === 'function') {
            var pidStr = Function.prototype.toString.call(ctx2dCtor.prototype.putImageData);
            if (pidStr.indexOf('[native code]') === -1) {
              botScore += 35;
              flags.push('native_hook_putImageData');
            }
          }
          if (typeof ctx2dCtor.prototype.getImageData === 'function') {
            var gidStr = Function.prototype.toString.call(ctx2dCtor.prototype.getImageData);
            if (gidStr.indexOf('[native code]') === -1) {
              botScore += 35;
              flags.push('native_hook_getImageData');
            }
          }
        }
      } catch (e) {}

      // Behavioral telemetry flags (auto-scroll / hyper-velocity / robotic cadence / static or robotic mouse / untrusted clicks)
      var scrollEval = evaluateScrollBehavior();
      if (scrollEval.flags.length > 0) {
        botScore += scrollEval.score;
        for (var sf = 0; sf < scrollEval.flags.length; sf++) {
          flags.push(scrollEval.flags[sf]);
        }
      }
      if (behaviorTelemetry.syntheticScrollCount >= 25) {
        botScore += 30;
        flags.push('synthetic_scroll_detected');
      }
      if (behaviorTelemetry.untrustedClickCount >= 3) {
        botScore += 25;
        flags.push('untrusted_click_detected');
      }
    }

    // Canvas fingerprint
    try {
      if (typeof document !== 'undefined') {
        var canvas = document.createElement('canvas');
        canvas.width = 200;
        canvas.height = 50;
        var ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.textBaseline = 'top';
          ctx.font = '14px Arial';
          ctx.fillStyle = '#f60';
          ctx.fillRect(10, 5, 60, 20);
          ctx.fillStyle = '#069';
          ctx.fillText('Truyen24h Security <canvas> 1.0', 12, 10);
          var dataUrl = canvas.toDataURL();
          components.push('canvas:' + sha256(dataUrl).substring(0, 16));
        }
      }
    } catch (e) {
      components.push('canvas_err');
    }

    // WebGL fingerprint
    try {
      if (typeof document !== 'undefined') {
        var glCanvas = document.createElement('canvas');
        var gl = glCanvas.getContext('webgl') || glCanvas.getContext('experimental-webgl');
        if (gl) {
          var debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
          if (debugInfo) {
            var vendor = gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL) || '';
            var renderer = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || '';
            components.push('gl:' + vendor + '|' + renderer);
            if (/swiftshader|llvmpipe|virtualbox/i.test(renderer)) {
              botScore += 30;
              flags.push('headless_gl_renderer');
            }
          }
        }
      }
    } catch (e) {
      components.push('gl_err');
    }

    // Timezone
    try {
      components.push('tz:' + Intl.DateTimeFormat().resolvedOptions().timeZone);
    } catch (e) {
      components.push('tz_err');
    }

    var rawString = components.join(';');
    var fpHash = sha256(rawString);

    return {
      fingerprint: fpHash,
      botScore: botScore,
      flags: flags,
      rawSummary: rawString.substring(0, 100)
    };
  }

  // 4. Request Signer for Reader APIs
  var SECRET_SALT = __VM_SIGNATURE_SALT__;

  function signReaderRequest(chapterId, timestamp, nonce, fpInfo) {
    if (!fpInfo) {
      fpInfo = collectFingerprint();
    }
    var payload = [
      fpInfo.fingerprint,
      timestamp,
      chapterId,
      nonce,
      fpInfo.botScore,
      SECRET_SALT
    ].join(':');

    var signature = sha256(payload);

    return {
      signature: signature,
      fingerprint: fpInfo.fingerprint,
      timestamp: timestamp,
      nonce: nonce,
      botScore: fpInfo.botScore,
      flags: fpInfo.flags
    };
  }

  // @no-vm
  function __novm_blitPermutedPixels(scrambledData, outputData, origRowMap, M, N) {
    var C = new Uint32Array(scrambledData.buffer, scrambledData.byteOffset, scrambledData.byteLength >>> 2);
    var A = new Uint32Array(outputData.buffer, outputData.byteOffset, outputData.byteLength >>> 2);
    for (var c = 0; c < N; c++) {
      var srcRowOffset = c * M;
      for (var k = 0; k < M; k++) {
        A[origRowMap[k] * N + c] = C[srcRowOffset + k];
      }
    }
  }

  // Behavioral telemetry tracker (runs inside VM to detect Auto-Scroll, static mouse & robotic pointer)
  var behaviorTelemetry = {
    lastRealInputAt: 0,
    syntheticScrollCount: 0,
    untrustedClickCount: 0,
    untrustedPointerCount: 0,
    trustedWheelCount: 0,
    trustedKeyCount: 0,
    touchEventCount: 0,
    mouseMoveCount: 0,
    mouseDistancePx: 0,
    mouseDirectionChanges: 0,
    lastMouseX: null,
    lastMouseY: null,
    lastMouseDx: 0,
    lastMouseDy: 0,
    lastMouseMoveAt: 0,
    totalDownScrollPx: 0,
    downScrollStepCount: 0,
    lastScrollY: 0,
    lastScrollAt: 0,
    lastUnassistedDy: 0,
    unassistedDownPx: 0,
    unassistedStepCount: 0,
    roboticStepCount: 0,
    fastVelocityStreak: 0,
    maxVelocityPxPerSec: 0
  };

  function evaluateScrollBehavior() {
    var sFlags = [];
    var sScore = 0;
    var isMobileDevice = false;
    try {
      var uaCheck = (typeof navigator !== 'undefined' && navigator.userAgent) ? navigator.userAgent : '';
      isMobileDevice = /mobile|android|iphone|ipad/i.test(uaCheck) || behaviorTelemetry.touchEventCount > 0;
    } catch (e) {}

    // 1. Auto-scroll without real wheel/touch/pointerdown/keydown input (catches both fast & random-delay extensions)
    if (behaviorTelemetry.unassistedDownPx >= 1800 && behaviorTelemetry.unassistedStepCount >= 6) {
      sFlags.push('no_input_scroll_sweep');
      sScore += 40;
    }
    // 2. Sustained superhuman scroll velocity (> 4500 px/s across >= 6 consecutive downward steps)
    if (behaviorTelemetry.fastVelocityStreak >= 6) {
      sFlags.push('hyper_scroll_velocity');
      sScore += 35;
    }
    // 3. Fixed pixel step cadence without real input (catches extensions using random sleep + fixed scrollBy(0, step))
    if (behaviorTelemetry.roboticStepCount >= 8) {
      sFlags.push('robotic_scroll_cadence');
      sScore += 35;
    }
    // 4. Synthetic mouse/pointer events dispatched by script/extension (isTrusted === false)
    if (behaviorTelemetry.untrustedPointerCount >= 3) {
      sFlags.push('untrusted_pointer_events');
      sScore += 45;
    }
    // 5. Desktop scrolling deeply with zero mouse movement (strong signal for headless/extension auto-scroll)
    if (!isMobileDevice) {
      if (
        behaviorTelemetry.totalDownScrollPx >= 2000 &&
        behaviorTelemetry.downScrollStepCount >= 6 &&
        behaviorTelemetry.mouseDistancePx < 15 &&
        (behaviorTelemetry.unassistedDownPx >= 1200 || (behaviorTelemetry.trustedWheelCount === 0 && behaviorTelemetry.trustedKeyCount === 0))
      ) {
        sFlags.push('no_mouse_movement_scroll');
        sScore += 45;
      } else if (
        behaviorTelemetry.totalDownScrollPx >= 4500 &&
        behaviorTelemetry.downScrollStepCount >= 12 &&
        behaviorTelemetry.mouseMoveCount === 0
      ) {
        // Moderate signal alone (avoids blocking legitimate wheel/keyboard-only desktop readers),
        // but triggers quarantine when combined with any environment/pace anomaly.
        sFlags.push('static_mouse_prolonged_scroll');
        sScore += 25;
      }
      // 6. Perfectly collinear robotic mouse movement (zero human micro-jitter across >= 20 samples & >= 300px)
      if (
        behaviorTelemetry.mouseMoveCount >= 20 &&
        behaviorTelemetry.mouseDistancePx >= 300 &&
        behaviorTelemetry.mouseDirectionChanges === 0
      ) {
        sFlags.push('robotic_linear_mouse');
        sScore += 35;
      }
    }

    return {
      suspicious: sScore >= 35,
      score: sScore,
      flags: sFlags,
      unassistedDownPx: Math.round(behaviorTelemetry.unassistedDownPx),
      maxVelocityPxPerSec: Math.round(behaviorTelemetry.maxVelocityPxPerSec),
      mouseMoveCount: behaviorTelemetry.mouseMoveCount,
      mouseDistancePx: Math.round(behaviorTelemetry.mouseDistancePx)
    };
  }

  try {
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      behaviorTelemetry.lastScrollY = typeof window.scrollY === 'number' ? window.scrollY : 0;
      var markRealInput = function(e) {
        if (e && e.isTrusted === true) {
          behaviorTelemetry.lastRealInputAt = Date.now();
          behaviorTelemetry.syntheticScrollCount = 0;
          behaviorTelemetry.unassistedDownPx = 0;
          behaviorTelemetry.unassistedStepCount = 0;
          behaviorTelemetry.roboticStepCount = 0;
          behaviorTelemetry.fastVelocityStreak = 0;
          var evType = typeof e.type === 'string' ? e.type : '';
          if (evType === 'wheel') {
            behaviorTelemetry.trustedWheelCount += 1;
          } else if (evType === 'keydown') {
            behaviorTelemetry.trustedKeyCount += 1;
          } else if (evType === 'touchmove' || evType === 'touchstart') {
            behaviorTelemetry.touchEventCount += 1;
          }
        }
      };
      var trackPointerMove = function(e) {
        if (!e) return;
        if (e.isTrusted === false) {
          behaviorTelemetry.untrustedPointerCount += 1;
          return;
        }
        if (typeof e.pointerType === 'string' && e.pointerType === 'touch') {
          behaviorTelemetry.touchEventCount += 1;
          return;
        }
        var x = typeof e.clientX === 'number' ? e.clientX : null;
        var y = typeof e.clientY === 'number' ? e.clientY : null;
        if (x === null || y === null) return;
        behaviorTelemetry.mouseMoveCount += 1;
        behaviorTelemetry.lastMouseMoveAt = Date.now();
        if (behaviorTelemetry.lastMouseX !== null && behaviorTelemetry.lastMouseY !== null) {
          var dx = x - behaviorTelemetry.lastMouseX;
          var dy = y - behaviorTelemetry.lastMouseY;
          var dist = Math.sqrt(dx * dx + dy * dy);
          if (dist > 0.5) {
            behaviorTelemetry.mouseDistancePx += dist;
            if (behaviorTelemetry.lastMouseDx !== 0 || behaviorTelemetry.lastMouseDy !== 0) {
              var cross = Math.abs(dx * behaviorTelemetry.lastMouseDy - dy * behaviorTelemetry.lastMouseDx);
              var prevLen = Math.sqrt(behaviorTelemetry.lastMouseDx * behaviorTelemetry.lastMouseDx + behaviorTelemetry.lastMouseDy * behaviorTelemetry.lastMouseDy);
              if (prevLen > 0.5 && (cross / (dist * prevLen)) > 0.08) {
                behaviorTelemetry.mouseDirectionChanges += 1;
              }
            }
            behaviorTelemetry.lastMouseDx = dx;
            behaviorTelemetry.lastMouseDy = dy;
          }
        }
        behaviorTelemetry.lastMouseX = x;
        behaviorTelemetry.lastMouseY = y;
      };
      window.addEventListener('wheel', markRealInput, { passive: true, capture: true });
      window.addEventListener('touchstart', markRealInput, { passive: true, capture: true });
      window.addEventListener('touchmove', markRealInput, { passive: true, capture: true });
      window.addEventListener('pointerdown', markRealInput, { passive: true, capture: true });
      window.addEventListener('mousedown', markRealInput, { passive: true, capture: true });
      window.addEventListener('keydown', markRealInput, { passive: true, capture: true });
      window.addEventListener('mousemove', trackPointerMove, { passive: true, capture: true });
      window.addEventListener('scroll', function() {
        var now = Date.now();
        var curY = typeof window.scrollY === 'number' ? window.scrollY : 0;
        var dy = curY - behaviorTelemetry.lastScrollY;
        var dt = behaviorTelemetry.lastScrollAt > 0 ? (now - behaviorTelemetry.lastScrollAt) : 0;
        var hasRecentRealInput = behaviorTelemetry.lastRealInputAt > 0 && (now - behaviorTelemetry.lastRealInputAt <= 1600);

        if (dy > 40) {
          behaviorTelemetry.totalDownScrollPx += dy;
          behaviorTelemetry.downScrollStepCount += 1;
          if (!hasRecentRealInput) {
            behaviorTelemetry.unassistedDownPx += dy;
            behaviorTelemetry.unassistedStepCount += 1;
            if (behaviorTelemetry.lastUnassistedDy > 0 && Math.abs(dy - behaviorTelemetry.lastUnassistedDy) <= 10) {
              behaviorTelemetry.roboticStepCount += 1;
            }
            behaviorTelemetry.lastUnassistedDy = dy;
          }
          if (dt > 5 && dt < 2000) {
            var vel = (dy * 1000) / dt;
            if (vel > behaviorTelemetry.maxVelocityPxPerSec) {
              behaviorTelemetry.maxVelocityPxPerSec = vel;
            }
            if (vel > 4500 && !hasRecentRealInput) {
              behaviorTelemetry.fastVelocityStreak += 1;
            } else if (vel < 2000) {
              behaviorTelemetry.fastVelocityStreak = 0;
            }
          }
        }

        if (behaviorTelemetry.lastRealInputAt > 0 && now - behaviorTelemetry.lastRealInputAt > 2500) {
          behaviorTelemetry.syntheticScrollCount += 1;
        }
        behaviorTelemetry.lastScrollY = curY;
        behaviorTelemetry.lastScrollAt = now;
      }, { passive: true, capture: true });
      window.addEventListener('click', function(e) {
        if (e && e.isTrusted === false) {
          behaviorTelemetry.untrustedClickCount += 1;
        }
      }, { passive: true, capture: true });
    }
  } catch (e) {}

  // Lock down canvas export methods on protected reader canvas instances
  function guardCanvasElement(targetCanvas) {
    if (!targetCanvas || targetCanvas.__t24h_guarded__) return;
    try {
      var blockedExport = function() {
        throw new Error('Protected canvas export is disabled');
      };
      Object.defineProperty(targetCanvas, 'toDataURL', {
        value: blockedExport,
        writable: false,
        configurable: false
      });
      Object.defineProperty(targetCanvas, 'toBlob', {
        value: function(cb) {
          if (typeof cb === 'function') cb(null);
          throw new Error('Protected canvas export is disabled');
        },
        writable: false,
        configurable: false
      });
      Object.defineProperty(targetCanvas, '__t24h_guarded__', {
        value: true,
        writable: false,
        configurable: false
      });
    } catch (e) {}
  }

  // 5. Session Key (K_session) Seed Unwrapping + 2D Permutation Matrix Decryptor matching Backend
  // Unwraps encryptedSeedPayload inside VM RAM using K_session + chapterId + sessionTimestamp + SECRET_SALT
  function unwrapSessionSeed(encryptedSeedPayload, sessionKey, chapterId, sessionTimestamp) {
    if (typeof encryptedSeedPayload !== 'string' || encryptedSeedPayload.length !== 16) {
      throw new Error('Encrypted seed payload không hợp lệ');
    }
    if (typeof sessionKey !== 'string' || sessionKey.length < 16) {
      throw new Error('Khóa phiên K_session không hợp lệ');
    }
    var maskHex = sha256(String(sessionKey) + ':' + String(chapterId) + ':' + String(sessionTimestamp) + ':' + SECRET_SALT);
    var lo = 0;
    for (var i = 4; i < 8; i++) {
      var encByte = parseInt(encryptedSeedPayload.substr(i * 2, 2), 16) & 0xff;
      var keyByte = parseInt(maskHex.substr(i * 2, 2), 16) & 0xff;
      lo = ((lo << 8) | ((encByte ^ keyByte) & 0xff)) >>> 0;
    }
    return lo >>> 0;
  }

  // Decrypts directly into an HTML5 Canvas element
  function decryptToCanvas(targetCanvas, scrambledImgOrData, origHeight, origWidth, seedOrEnvelope) {
    var N = origWidth;   // Scrambled height = original width
    var M = origHeight;  // Scrambled width = original height

    var seed;
    if (typeof seedOrEnvelope === 'number') {
      seed = seedOrEnvelope;
    } else if (seedOrEnvelope && typeof seedOrEnvelope === 'object') {
      seed = unwrapSessionSeed(
        seedOrEnvelope.encryptedSeedPayload,
        seedOrEnvelope.sessionKey,
        seedOrEnvelope.chapterId,
        seedOrEnvelope.sessionTimestamp
      );
    } else {
      throw new Error('Thiếu tham số giải mã phiên');
    }

    var prng = createPrng(seed);
    var pRow = generatePermutation(M, prng);
    var pCol = generatePermutation(M, prng);

    // Precompute combined inverse row mapping inside VM: origRowMap[k] = pRow[pCol[k]]
    var origRowMap = new Int32Array(M);
    for (var k = 0; k < M; k++) {
      origRowMap[k] = pRow[pCol[k]];
    }

    // Extract scrambled pixel buffer
    var ctx = targetCanvas.getContext('2d');
    var scrambledData = (scrambledImgOrData && scrambledImgOrData.data) ? scrambledImgOrData.data : null;
    if (!scrambledData) {
      // It is an HTMLImageElement
      var offscreen = document.createElement('canvas');
      offscreen.width = M; // Scrambled cols
      offscreen.height = N; // Scrambled rows
      var offCtx = offscreen.getContext('2d');
      offCtx.drawImage(scrambledImgOrData, 0, 0);
      scrambledData = offCtx.getImageData(0, 0, M, N).data;
    }

    // Resize target canvas to original dimensions
    targetCanvas.width = N;
    targetCanvas.height = M;

    // Render original image into target canvas in a single inverse permutation pass
    var outputImgData = ctx.createImageData(N, M);
    __novm_blitPermutedPixels(scrambledData, outputImgData.data, origRowMap, M, N);
    ctx.putImageData(outputImgData, 0, 0);
    guardCanvasElement(targetCanvas);

    return true;
  }

  // 6. T24C text package decryption (four rounds, reverse order)
  function readU32(bytes, offset) {
    return ((bytes[offset] & 0xff) * 0x1000000)
      + ((bytes[offset + 1] & 0xff) * 0x10000)
      + ((bytes[offset + 2] & 0xff) * 0x100)
      + (bytes[offset + 3] & 0xff);
  }

  function readU64(bytes, offset) {
    return readU32(bytes, offset) * 0x100000000 + readU32(bytes, offset + 4);
  }

  function mix32(value) {
    value |= 0;
    value ^= value >>> 16;
    value = Math.imul(value, 0x7FEB352D);
    value ^= value >>> 15;
    value = Math.imul(value, 0x846CA68B);
    value ^= value >>> 16;
    return value | 0;
  }

  function permutationSeed(baseSeed, round, length) {
    return mix32(baseSeed ^ Math.imul(round, 0x9E3779B9) ^ length);
  }

  function keystreamSeed(baseSeed, round, length) {
    var advanced = (baseSeed + Math.imul(round + 1, 0x85EBCA6B)) | 0;
    return mix32(advanced ^ length ^ 0xC2B2AE35);
  }

  function decryptTextBlock(input, seed) {
    var state = new Uint8Array(input);
    var baseSeed = seed | 0;
    for (var round = 3; round >= 0; round--) {
      var permutation = generatePermutation(state.length, createPrng(permutationSeed(baseSeed, round, state.length)));
      var unpermuted = new Uint8Array(state.length);
      for (var i = 0; i < state.length; i++) unpermuted[i] = state[permutation[i]];
      var streamPrng = createPrng(keystreamSeed(baseSeed, round, state.length));
      for (var j = 0; j < state.length; j++) state[j] = unpermuted[j] ^ Math.floor(streamPrng.next() * 256);
    }
    return state;
  }

  function decodeUtf8(bytes) {
    var chunks = [];
    var i = 0;
    while (i < bytes.length) {
      var first = bytes[i++];
      var code;
      var needed;
      var minimum;
      if (first < 0x80) {
        chunks.push(String.fromCharCode(first));
        continue;
      } else if (first >= 0xc2 && first <= 0xdf) {
        code = first & 0x1f;
        needed = 1;
        minimum = 0x80;
      } else if (first >= 0xe0 && first <= 0xef) {
        code = first & 0x0f;
        needed = 2;
        minimum = 0x800;
      } else if (first >= 0xf0 && first <= 0xf4) {
        code = first & 0x07;
        needed = 3;
        minimum = 0x10000;
      } else {
        throw new Error('Nội dung giải mã không phải UTF-8 hợp lệ');
      }
      if (i + needed > bytes.length) throw new Error('Nội dung UTF-8 bị thiếu byte');
      for (var n = 0; n < needed; n++) {
        var next = bytes[i++];
        if ((next & 0xc0) !== 0x80) throw new Error('Nội dung UTF-8 không hợp lệ');
        code = (code << 6) | (next & 0x3f);
      }
      if (code < minimum || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) {
        throw new Error('Nội dung UTF-8 không hợp lệ');
      }
      chunks.push(String.fromCodePoint(code));
    }
    return chunks.join('');
  }

  function decryptChapter(encrypted, metadata) {
    antiDebugCheck();
    if (!metadata || typeof metadata !== 'object') throw new Error('Thiếu thông tin phiên đọc');
    var bytes;
    if (encrypted instanceof ArrayBuffer) {
      bytes = new Uint8Array(encrypted);
    } else if (ArrayBuffer.isView(encrypted)) {
      bytes = new Uint8Array(encrypted.buffer, encrypted.byteOffset, encrypted.byteLength);
    } else if (Array.isArray(encrypted)) {
      bytes = new Uint8Array(encrypted);
    } else {
      throw new Error('Dữ liệu mã hóa không hợp lệ');
    }
    if (bytes.length < 68 || bytes[0] !== 84 || bytes[1] !== 50 || bytes[2] !== 52 || bytes[3] !== 67) {
      throw new Error('Sai định dạng gói mã hóa');
    }
    var version = bytes[4] * 256 + bytes[5];
    var chapterId = readU64(bytes, 8);
    var blockSize = readU32(bytes, 16);
    var rounds = readU32(bytes, 20);
    var blockCount = readU32(bytes, 24);
    var originalLength = readU64(bytes, 28);
    if (version !== 1 || chapterId !== metadata.chapterId || blockSize !== 64 || rounds !== 4) {
      throw new Error('Phiên bản hoặc thông tin chương không tương thích');
    }
    if (blockCount < 1 || blockCount > 100000 || originalLength < 0 || originalLength > 10000000) {
      throw new Error('Kích thước nội dung không hợp lệ');
    }
    if (!Array.isArray(metadata.blockSeeds) || metadata.blockSeeds.length !== blockCount) {
      throw new Error('Thiếu seed giải mã cho khối nội dung');
    }

    var covered = new Uint8Array(36 + bytes.length - 68);
    covered.set(bytes.subarray(0, 36), 0);
    covered.set(bytes.subarray(68), 36);
    var checksum = sha256Bytes(covered);
    for (var checksumIndex = 0; checksumIndex < 32; checksumIndex++) {
      var expected = ('0' + bytes[36 + checksumIndex].toString(16)).slice(-2);
      if (checksum.substring(checksumIndex * 2, checksumIndex * 2 + 2) !== expected) {
        throw new Error('Checksum nội dung không khớp');
      }
    }

    var plaintext = new Uint8Array(originalLength);
    var offset = 68;
    var outputOffset = 0;
    for (var blockIndex = 0; blockIndex < blockCount; blockIndex++) {
      if (offset + 8 > bytes.length) throw new Error('Gói mã hóa bị thiếu dữ liệu');
      var index = readU32(bytes, offset);
      var length = readU32(bytes, offset + 4);
      offset += 8;
      if (index !== blockIndex || length < 0 || length > blockSize || offset + length > bytes.length) {
        throw new Error('Khối nội dung không hợp lệ');
      }
      var seed = metadata.blockSeeds[blockIndex];
      if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295) throw new Error('Seed giải mã không hợp lệ');
      var block = decryptTextBlock(bytes.subarray(offset, offset + length), seed);
      offset += length;
      if (outputOffset + block.length > plaintext.length) throw new Error('Độ dài nội dung không khớp');
      plaintext.set(block, outputOffset);
      outputOffset += block.length;
    }
    if (offset !== bytes.length || outputOffset !== originalLength) throw new Error('Độ dài nội dung không khớp');
    return decodeUtf8(plaintext);
  }

  // 7. Anti-debugging trap inside VM execution
  function antiDebugCheck() {
    var t0 = Date.now();
    var acc = 0;
    for (var i = 0; i < 5000; i++) {
      acc = (acc + ((i * 3) ^ 0x5a)) | 0;
    }
    var t1 = Date.now();
    if (t1 - t0 > 1500) {
      throw new Error('Debugger detected');
    }
    return acc;
  }

  // Export to global scope
  var SecurityAPI = {
    version: '3.2.0',
    getFingerprint: collectFingerprint,
    getScrollAnomaly: evaluateScrollBehavior,
    signRequest: signReaderRequest,
    unwrapSessionSeed: unwrapSessionSeed,
    decryptToCanvas: decryptToCanvas,
    decryptChapter: decryptChapter,
    checkDebug: antiDebugCheck
  };

  try {
    globalThis.__TRUYEN24H_VM_CORE__ = SecurityAPI;
  } catch (e) {}

  if (typeof window !== 'undefined') {
    window.__TRUYEN24H_VM_CORE__ = SecurityAPI;
  }
  if (typeof global !== 'undefined') {
    global.__TRUYEN24H_VM_CORE__ = SecurityAPI;
  }

})(typeof window !== 'undefined' ? window : globalThis);
