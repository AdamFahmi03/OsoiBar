/* ============================================================
   Osoi Bar — Customer Order Ready Alert
   Pantau perubahan status order ke "ready" & mainkan audio + popup
   ============================================================ */
;(function () {
  'use strict'

  var readyAudio = new Audio('assets/order-ready.mp3')
  var audioUnlocked = false
  var knownStatus = {}
  var initialized = false

  // Buka izin autoplay pada interaksi pertama pelanggan (sentuhan/klik)
  function unlockAudio() {
    if (audioUnlocked) return
    audioUnlocked = true
    readyAudio
      .play()
      .then(function () {
        readyAudio.pause()
        readyAudio.currentTime = 0
      })
      .catch(function () {
        /* abaikan jika belum dibenarkan */
      })
    document.removeEventListener('click', unlockAudio)
    document.removeEventListener('touchstart', unlockAudio)
  }
  document.addEventListener('click', unlockAudio, { once: true })
  document.addEventListener('touchstart', unlockAudio, { once: true })

  function playReadySound() {
    try {
      readyAudio.currentTime = 0
      readyAudio.play().catch(function () {})
    } catch (e) {}
    if (navigator.vibrate) {
      navigator.vibrate([200, 100, 200])
    }
  }

  function showReadyModal(order) {
    var old = document.getElementById('osoi-ready-modal')
    if (old) old.remove()

    var wrap = document.createElement('div')
    wrap.id = 'osoi-ready-modal'
    wrap.setAttribute('role', 'dialog')
    wrap.setAttribute('aria-modal', 'true')
    wrap.style.cssText =
      'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,0.68);' +
      'display:flex;align-items:center;justify-content:center;padding:16px;' +
      'backdrop-filter:blur(3px);'

    var shortId = order.id ? String(order.id).slice(-6).toUpperCase() : ''
    wrap.innerHTML =
      '<div style="background:#fff;color:#111;width:100%;max-width:360px;border-radius:18px;padding:24px;text-align:center;box-shadow:0 24px 60px rgba(0,0,0,0.35);">' +
      '<div style="display:inline-block;background:#16a34a;color:#fff;font-size:12px;font-weight:700;padding:4px 12px;border-radius:999px;text-transform:uppercase;margin-bottom:12px;">Order Ready</div>' +
      '<h2 style="margin:0 0 8px;font-size:22px;">Minuman Dah Siap!</h2>' +
      '<p style="margin:0 0 20px;color:#555;font-size:15px;">Order <strong>#' +
      shortId +
      '</strong> sedia untuk diambil di kaunter Osoi Bar.</p>' +
      '<button type="button" id="osoi-ready-ok" style="width:100%;border:0;border-radius:12px;background:#16a34a;color:#fff;font-size:16px;font-weight:700;padding:13px;cursor:pointer;">OK, Saya Datang!</button>' +
      '</div>'

    document.body.appendChild(wrap)
    document.getElementById('osoi-ready-ok').addEventListener('click', function () {
      readyAudio.pause()
      readyAudio.currentTime = 0
      wrap.remove()
    })
  }

  async function checkCustomerOrders() {
    if (!window.Osoi) return
    var orders = null

    // Sesuaikan dengan fungsi dalam store.js (jika ada)
    try {
      if (typeof Osoi.myOrders === 'function') {
        orders = await Osoi.myOrders()
      } else if (typeof Osoi.customerOrders === 'function') {
        orders = await Osoi.customerOrders()
      } else if (typeof Osoi.session === 'function') {
        var s = await Osoi.session()
        orders = s && s.orders
      }
    } catch (e) {
      return
    }

    if (!Array.isArray(orders)) return

    orders.forEach(function (o) {
      var prev = knownStatus[o.id]
      if (initialized && prev !== 'ready' && o.status === 'ready') {
        playReadySound()
        showReadyModal(o)
      }
      knownStatus[o.id] = o.status
    })
    initialized = true
  }

  if (window.Osoi && typeof Osoi.onChange === 'function') {
    Osoi.onChange(checkCustomerOrders)
  }
  checkCustomerOrders()
})()