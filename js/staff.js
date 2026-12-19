/* ============================================================
   Osoi Bar — Staff Portal (vanilla JS)
   Paparan: overview, orders, payments, menu, customers, new-order
   Upgrade: Notifikasi bunyi (Order Alert) + Ringkasan Jualan Harian
   ============================================================ */
;(function () {
  'use strict'

  var root = document.getElementById('root')

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
  }
  function icon(name, attrs) {
    return '<i data-lucide="' + name + '" ' + (attrs || '') + '></i>'
  }
  function money(n) {
    return Number(n).toFixed(2)
  }

  // ---------- Notifikasi Bunyi (Web Audio API) ----------
  var audioCtx = null
  var soundEnabled = localStorage.getItem('osoi.staff.sound') !== 'off'
  var knownOrderIds = null

  function ensureAudio() {
    if (!audioCtx) {
      var AudioContextClass = window.AudioContext || window.webkitAudioContext
      if (AudioContextClass) audioCtx = new AudioContextClass()
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(function () {})
    }
  }

  function playOrderChime() {
    if (!soundEnabled) return
    try {
      ensureAudio()
      if (audioCtx) {
        var now = audioCtx.currentTime
        // Nada 1 (Ding tinggi macam Shopee)
        var o1 = audioCtx.createOscillator()
        var g1 = audioCtx.createGain()
        o1.type = 'triangle'
        o1.frequency.setValueAtTime(1046.5, now) // C6
        g1.gain.setValueAtTime(0.001, now)
        g1.gain.exponentialRampToValueAtTime(0.3, now + 0.02)
        g1.gain.exponentialRampToValueAtTime(0.001, now + 0.25)
        o1.connect(g1)
        g1.connect(audioCtx.destination)
        o1.start(now)
        o1.stop(now + 0.28)

        // Nada 2 (Chime naik)
        var o2 = audioCtx.createOscillator()
        var g2 = audioCtx.createGain()
        o2.type = 'sine'
        o2.frequency.setValueAtTime(1318.5, now + 0.12) // E6
        g2.gain.setValueAtTime(0.001, now + 0.12)
        g2.gain.exponentialRampToValueAtTime(0.3, now + 0.14)
        g2.gain.exponentialRampToValueAtTime(0.001, now + 0.45)
        o2.connect(g2)
        g2.connect(audioCtx.destination)
        o2.start(now + 0.12)
        o2.stop(now + 0.48)
      }

      // Suara ceria sebut "Osoi Bar! Order received!"
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel()
        var msg = new SpeechSynthesisUtterance('Osoi Bar! Order received!')
        msg.lang = 'en-US'
        msg.rate = 1.1 // Laju sikit supaya ceria
        msg.pitch = 1.3 // Nada tinggi sikit
        setTimeout(function () {
          window.speechSynthesis.speak(msg)
        }, 220)
      }
    } catch (e) {
      /* abaikan jika browser menyekat audio */
    }
  }
  
  function checkNewOrders(orders) {
    if (!orders) return
    var currentIds = {}
    orders.forEach(function (o) {
      currentIds[o.id] = true
    })
    // Jangan bunyi pada load kali pertama
    if (knownOrderIds !== null) {
      var hasNew = orders.some(function (o) {
        return !knownOrderIds[o.id] && o.status === 'received'
      })
      if (hasNew) playOrderChime()
    }
    knownOrderIds = currentIds
  }

  // ---------- Ringkasan Jualan Harian ----------
  function isToday(iso) {
    if (!iso) return false
    var d = new Date(iso)
    var now = new Date()
    return (
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate()
    )
  }

  function getTodayStats(orders) {
    var sales = 0
    var cups = 0
    ;(orders || []).forEach(function (o) {
      if (!isToday(o.createdAt)) return
      if (o.paymentStatus === 'paid') {
        sales += Number(o.total || 0)
        ;(o.items || []).forEach(function (i) {
          cups += Number(i.quantity || 0)
        })
      }
    })
    return { sales: sales, cups: cups }
  }

  var CATEGORIES = ['Espresso', 'Matcha', 'Chocolate', 'Tea', 'Seasonal']
  var emptyMenuItem = {
    name: '',
    description: '',
    category: 'Espresso',
    price: 0,
    imageStyle: 'americano',
    active: true,
  }

  var state = {
    data: null,
    error: '',
    busy: '',
    menuEditor: null, // objek (ada id = edit, tiada id = baru)
    deleteId: '',
    view: 'overview',
    orderItems: {},
    orderCustomer: '',
    walkInName: '',
    orderType: 'pickup',
    orderNotes: '',
  }

  // ---------- Data ----------
  async function loadDashboard() {
    var result = await Osoi.staffDashboard()
    if (!result) {
      window.location.assign('staff-login.html')
      return
    }
    checkNewOrders(result.orders)
    state.data = result
    state.error = ''
    render()
  }

  async function runUpdate(fn, key) {
    state.busy = key
    render()
    try {
      await fn()
      state.busy = ''
      await loadDashboard()
    } catch (e) {
      state.busy = ''
      state.error = e instanceof Error ? e.message : 'Unable to update.'
      render()
    }
  }

  async function saveMenuItem() {
    var editor = state.menuEditor
    if (!editor) return
    state.busy = 'menu-save'
    state.error = ''
    render()
    try {
      var body = {
        name: editor.name,
        description: editor.description,
        category: editor.category,
        price: editor.price,
        imageStyle: editor.imageStyle,
        active: editor.active,
      }
      await Osoi.staffSaveMenu(body, editor.id)
      state.busy = ''
      state.menuEditor = null
      await loadDashboard()
    } catch (e) {
      state.busy = ''
      state.error = e instanceof Error ? e.message : 'Unable to save menu item.'
      render()
    }
  }

  async function deleteMenuItem(id) {
    state.busy = 'delete-' + id
    state.error = ''
    render()
    try {
      await Osoi.staffDeleteMenu(id)
      state.busy = ''
      state.deleteId = ''
      await loadDashboard()
    } catch (e) {
      state.busy = ''
      state.error = e instanceof Error ? e.message : 'Unable to delete menu item.'
      render()
    }
  }

  async function createCounterOrder() {
    var items = Object.keys(state.orderItems)
      .filter(function (id) {
        return state.orderItems[id] > 0
      })
      .map(function (id) {
        return { product: id, quantity: state.orderItems[id] }
      })
    state.busy = 'order-create'
    state.error = ''
    render()
    try {
      await Osoi.staffCreateOrder({
        customer: state.orderCustomer || undefined,
        walkInCustomerName: state.orderCustomer ? undefined : state.walkInName,
        orderType: state.orderType,
        notes: state.orderNotes,
        items: items,
      })
      state.busy = ''
      state.orderItems = {}
      state.orderCustomer = ''
      state.walkInName = ''
      state.orderNotes = ''
      state.view = 'orders'
      await loadDashboard()
    } catch (e) {
      state.busy = ''
      state.error = e instanceof Error ? e.message : 'Unable to create counter order.'
      render()
    }
  }

  // ---------- Render ----------
  function counterTotal() {
    return state.data.menu.reduce(function (total, item) {
      return total + item.price * (state.orderItems[item.id] || 0)
    }, 0)
  }

  function orderCards(list) {
    if (!list.length) {
      return (
        '<div class="staff-empty">' +
        icon('circle-check') +
        '<strong>Queue clear</strong><span>Tiada pesanan aktif sekarang.</span></div>'
      )
    }
    return list
      .map(function (order) {
        var key = 'order-' + order.id
        var dis = state.busy === key ? 'disabled' : ''
        var actions = ''
        if (order.status === 'received') {
          actions +=
            '<button ' +
            dis +
            ' data-act="order-status" data-id="' +
            esc(order.id) +
            '" data-value="preparing">Start preparing ' +
            icon('chevron-right') +
            '</button>'
        }
        if (order.status === 'preparing') {
          actions +=
            '<button ' +
            dis +
            ' data-act="order-status" data-id="' +
            esc(order.id) +
            '" data-value="ready">Mark ready ' +
            icon('chevron-right') +
            '</button>'
        }
        if (order.paymentStatus === 'unpaid') {
          actions +=
            '<button class="staff-confirm-payment" ' +
            dis +
            ' data-act="order-paid" data-id="' +
            esc(order.id) +
            '">' +
            icon('circle-check') +
            ' Confirm paid</button>'
        }
        return (
          '<article class="staff-order-card">' +
          '<div class="staff-order-top"><div><strong>#' +
          esc(order.id.slice(-6).toUpperCase()) +
          '</strong><span>' +
          esc(order.customer) +
          ' · ' +
          esc(order.orderType) +
          '</span></div><strong>RM ' +
          money(order.total) +
          '</strong></div>' +
          '<p class="staff-order-items">' +
          order.items
            .map(function (i) {
              return esc(i.quantity + '× ' + i.name)
            })
            .join(', ') +
          '</p>' +
          '<div class="staff-order-status"><span class="staff-status staff-status--' +
          esc(order.status) +
          '">' +
          esc(order.status) +
          '</span><span class="staff-status staff-status--' +
          esc(order.paymentStatus) +
          '">' +
          esc(order.paymentStatus) +
          '</span></div>' +
          '<div class="staff-order-actions">' +
          actions +
          '</div></article>'
        )
      })
      .join('')
  }

  function menuEditorForm() {
    var m = state.menuEditor
    if (!m) return ''
    var editing = 'id' in m && m.id
    return (
      '<form class="staff-menu-form" data-form="menu">' +
      '<div class="staff-menu-form-heading"><div><p class="eyebrow">' +
      (editing ? 'Edit drink' : 'New drink') +
      '</p><strong>' +
      (editing ? esc(m.name) : 'Add to menu') +
      '</strong></div><button type="button" aria-label="Close menu editor" data-act="menu-close">' +
      icon('x', 'aria-hidden="true"') +
      '</button></div>' +
      '<label>Drink name<input required maxlength="80" data-field="name" value="' +
      esc(m.name) +
      '" /></label>' +
      '<label>Description<textarea required maxlength="240" rows="3" data-field="description">' +
      esc(m.description) +
      '</textarea></label>' +
      '<div class="staff-menu-form-row">' +
      '<label>Category<select data-field="category">' +
      CATEGORIES.map(function (c) {
        return '<option' + (c === m.category ? ' selected' : '') + '>' + c + '</option>'
      }).join('') +
      '</select></label>' +
      '<label>Price (RM)<input required type="number" min="0" max="1000" step="0.01" data-field="price" value="' +
      esc(m.price) +
      '" /></label></div>' +
      '<label>Fallback artwork<select data-field="imageStyle">' +
      [
        ['americano', 'Americano'],
        ['latte', 'Latte'],
        ['matcha', 'Matcha'],
        ['chocolate', 'Chocolate'],
      ]
        .map(function (o) {
          return '<option value="' + o[0] + '"' + (o[0] === m.imageStyle ? ' selected' : '') + '>' + o[1] + '</option>'
        })
        .join('') +
      '</select></label>' +
      '<label class="staff-menu-availability"><input type="checkbox" data-field="active"' +
      (m.active ? ' checked' : '') +
      ' /> Available for customers</label>' +
      '<button class="staff-menu-save" type="submit" ' +
      (state.busy === 'menu-save' ? 'disabled' : '') +
      '>' +
      icon('save', 'aria-hidden="true"') +
      (state.busy === 'menu-save' ? 'Saving…' : 'Save drink') +
      '</button></form>'
    )
  }

  function menuList() {
    return state.data.menu
      .map(function (item) {
        var key = 'menu-' + item.id
        var bottom =
          state.deleteId === item.id
            ? '<div class="staff-menu-confirm"><span>Remove this drink from the menu?</span>' +
              '<button ' +
              (state.busy === 'delete-' + item.id ? 'disabled' : '') +
              ' data-act="menu-delete-yes" data-id="' +
              esc(item.id) +
              '">Yes, remove</button>' +
              '<button data-act="menu-delete-cancel">Cancel</button></div>'
            : '<div class="staff-menu-actions">' +
              '<button data-act="menu-edit" data-id="' +
              esc(item.id) +
              '">' +
              icon('pencil', 'aria-hidden="true"') +
              ' Edit</button>' +
              '<button class="staff-menu-delete" data-act="menu-delete" data-id="' +
              esc(item.id) +
              '">' +
              icon('trash-2', 'aria-hidden="true"') +
              ' Delete</button></div>'
        return (
          '<article class="staff-menu-item"><div class="staff-menu-item-top"><span><strong>' +
          esc(item.name) +
          '</strong><small>' +
          esc(item.category) +
          ' · RM ' +
          money(item.price) +
          '</small></span>' +
          '<input aria-label="' +
          (item.active ? 'Disable' : 'Enable') +
          ' ' +
          esc(item.name) +
          '" type="checkbox" data-act="menu-toggle" data-id="' +
          esc(item.id) +
          '"' +
          (item.active ? ' checked' : '') +
          (state.busy === key ? ' disabled' : '') +
          ' /></div><p>' +
          esc(item.description) +
          '</p>' +
          bottom +
          '</article>'
        )
      })
      .join('')
  }

  function newOrderForm() {
    var d = state.data
    var total = counterTotal()
    return (
      '<form class="staff-panel staff-module staff-counter-order" data-form="order">' +
      '<div class="staff-panel-heading"><div><p class="eyebrow">Counter service</p><h2>Create order</h2></div><span>RM ' +
      money(total) +
      '</span></div>' +
      '<div class="staff-counter-customer">' +
      '<label>Registered customer (optional)<select data-field="orderCustomer">' +
      '<option value="">Walk-in / no account</option>' +
      d.customers
        .map(function (c) {
          return (
            '<option value="' +
            esc(c.id) +
            '"' +
            (state.orderCustomer === c.id ? ' selected' : '') +
            '>' +
            esc(c.name || c.email) +
            '</option>'
          )
        })
        .join('') +
      '</select></label>' +
      (!state.orderCustomer
        ? '<label>Walk-in customer name<input required maxlength="80" placeholder="e.g. Encik Ahmad" data-field="walkInName" value="' +
          esc(state.walkInName) +
          '" /></label>'
        : '') +
      '<label>Order type<select data-field="orderType">' +
      '<option value="pickup"' +
      (state.orderType === 'pickup' ? ' selected' : '') +
      '>Pickup</option>' +
      '<option value="dine-in"' +
      (state.orderType === 'dine-in' ? ' selected' : '') +
      '>Dine-in</option></select></label></div>' +
      '<div class="staff-counter-menu">' +
      d.menu
        .filter(function (i) {
          return i.active
        })
        .map(function (item) {
          var q = state.orderItems[item.id] || 0
          return (
            '<article><div><strong>' +
            esc(item.name) +
            '</strong><span>' +
            esc(item.category) +
            ' · RM ' +
            money(item.price) +
            '</span></div><div class="staff-counter-quantity">' +
            '<button type="button" aria-label="Remove one ' +
            esc(item.name) +
            '" data-act="qty-dec" data-id="' +
            esc(item.id) +
            '"' +
            (q === 0 ? ' disabled' : '') +
            '>' +
            icon('minus', 'aria-hidden="true"') +
            '</button><strong>' +
            q +
            '</strong>' +
            '<button type="button" aria-label="Add one ' +
            esc(item.name) +
            '" data-act="qty-inc" data-id="' +
            esc(item.id) +
            '"' +
            (q >= 20 ? ' disabled' : '') +
            '>' +
            icon('plus', 'aria-hidden="true"') +
            '</button></div></article>'
          )
        })
        .join('') +
      '</div>' +
      '<label class="staff-counter-notes">Order notes (optional)<textarea maxlength="300" rows="3" placeholder="Less ice, no sugar…" data-field="orderNotes">' +
      esc(state.orderNotes) +
      '</textarea></label>' +
      '<div class="staff-counter-submit"><div><span>Total</span><strong>RM ' +
      money(total) +
      '</strong></div>' +
      '<button type="submit" ' +
      (state.busy === 'order-create' || total <= 0 ? 'disabled' : '') +
      '>' +
      icon('circle-check', 'aria-hidden="true"') +
      (state.busy === 'order-create' ? 'Creating…' : 'Create counter order') +
      '</button></div></form>'
    )
  }

  function render() {
    var d = state.data
    if (!d) {
      root.innerHTML =
        '<main class="staff-portal staff-portal--loading">' +
        icon('refresh-cw', 'class="staff-spinner"') +
        '<p>' +
        esc(state.error || 'Loading Osoi counter…') +
        '</p></main>'
      if (window.lucide) window.lucide.createIcons()
      return
    }

    var liveOrders = d.orders.filter(function (o) {
      return ['received', 'preparing', 'ready'].indexOf(o.status) >= 0
    })
    var unpaid = liveOrders.filter(function (o) {
      return o.paymentStatus === 'unpaid'
    }).length
    var activeMenu = d.menu.filter(function (i) {
      return i.active
    }).length
    var todayStats = getTodayStats(d.orders)
    var visibleOrders =
      state.view === 'payments'
        ? liveOrders.filter(function (o) {
            return o.paymentStatus === 'unpaid'
          })
        : liveOrders

    var html =
      '<main class="staff-portal">' +
      '<header class="staff-portal-header"><div><p class="eyebrow">Osoi counter</p><h1>Staff Portal</h1>' +
      '<p>Hi ' +
      esc(d.staff.name) +
      '. Urus queue, bayaran dan menu dari sini.</p></div>' +
      '<div class="staff-header-actions">' +
      (state.view !== 'overview'
        ? '<button class="staff-icon-button" data-act="view" data-value="overview">' +
          icon('arrow-left', 'aria-hidden="true"') +
          ' Overview</button>'
        : '') +
      '<button class="staff-icon-button" data-act="toggle-sound" title="Toggle new order alert sound">' +
      icon(soundEnabled ? 'volume-2' : 'volume-x', 'aria-hidden="true"') +
      ' ' +
      (soundEnabled ? 'Alert: On' : 'Alert: Off') +
      '</button>' +
      '<button class="staff-icon-button staff-new-order" data-act="view" data-value="new-order">' +
      icon('plus', 'aria-hidden="true"') +
      ' New order</button>' +
      '<button class="staff-icon-button" data-act="refresh">' +
      icon('refresh-cw', 'aria-hidden="true"') +
      ' Refresh</button>' +
      '<button class="staff-icon-button staff-logout" data-act="logout">' +
      icon('log-out', 'aria-hidden="true"') +
      ' Log out</button></div></header>' +
      (state.error ? '<p class="staff-portal-error" role="alert">' + esc(state.error) + '</p>' : '')

    if (state.view === 'overview') {
      html +=
        '<section class="staff-metrics" aria-label="Store overview">' +
        [
          ['Live orders', liveOrders.length, 'shopping-bag', 'orders'],
          ['Awaiting payment', unpaid, 'clock-3', 'payments'],
          ['Sales today', 'RM ' + money(todayStats.sales), 'wallet', 'orders'],
          ['Cups sold today', todayStats.cups, 'cup-soda', 'orders'],
          ['Active drinks', activeMenu, 'coffee', 'menu'],
          ['Customers', d.customerCount, 'users-round', 'customers'],
        ]
          .map(function (m) {
            return (
              '<button data-act="view" data-value="' +
              m[3] +
              '">' +
              icon(m[2], 'aria-hidden="true"') +
              '<span>' +
              m[0] +
              '</span><strong>' +
              m[1] +
              '</strong>' +
              icon('chevron-right', 'class="staff-metric-arrow" aria-hidden="true"') +
              '</button>'
            )
          })
          .join('') +
        '</section>'
    }

    if (state.view === 'orders' || state.view === 'payments') {
      var pay = state.view === 'payments'
      html +=
        '<div class="staff-portal-grid staff-portal-grid--single"><section class="staff-panel">' +
        '<div class="staff-panel-heading"><div><p class="eyebrow">' +
        (pay ? 'Payment counter' : 'Live queue') +
        '</p><h2>' +
        (pay ? 'Awaiting payment' : 'Customer orders') +
        '</h2></div><span>' +
        visibleOrders.length +
        ' active</span></div>' +
        '<div class="staff-order-list">' +
        orderCards(visibleOrders) +
        '</div></section></div>'
    }

    if (state.view === 'menu') {
      html +=
        '<div class="staff-portal-grid staff-portal-grid--single"><aside class="staff-panel">' +
        '<div class="staff-panel-heading"><div><p class="eyebrow">Menu management</p><h2>Drinks</h2></div>' +
        '<button class="staff-add-menu" data-act="menu-add">' +
        icon('plus', 'aria-hidden="true"') +
        ' Add drink</button></div>' +
        menuEditorForm() +
        '<div class="staff-menu-list">' +
        menuList() +
        '</div></aside></div>'
    }

    if (state.view === 'customers') {
      html +=
        '<section class="staff-panel staff-module"><div class="staff-panel-heading"><div><p class="eyebrow">Customer directory</p><h2>Registered customers</h2></div><span>' +
        d.customerCount +
        ' total</span></div><div class="staff-customer-list">' +
        d.customers
          .map(function (c) {
            return (
              '<article><div class="staff-customer-avatar">' +
              icon('user-round', 'aria-hidden="true"') +
              '</div><div><strong>' +
              esc(c.name || 'Osoi customer') +
              '</strong><span>' +
              esc(c.email) +
              '</span></div><small>' +
              c.points +
              ' pts · ' +
              c.stamps +
              ' stamps</small></article>'
            )
          })
          .join('') +
        '</div></section>'
    }

    if (state.view === 'new-order') html += newOrderForm()

    html += '</main>'
    root.innerHTML = html
    if (window.lucide) window.lucide.createIcons()
  }

  // ---------- Event delegation ----------
  root.addEventListener('click', function (event) {
    ensureAudio()
    var el = event.target.closest('[data-act]')
    if (!el || el.tagName === 'INPUT') return
    var act = el.dataset.act
    var id = el.dataset.id
    var value = el.dataset.value

    switch (act) {
      case 'toggle-sound':
        soundEnabled = !soundEnabled
        localStorage.setItem('osoi.staff.sound', soundEnabled ? 'on' : 'off')
        if (soundEnabled) playOrderChime()
        render()
        break
      case 'view':
        state.view = value
        render()
        break
      case 'refresh':
        loadDashboard()
        break
      case 'logout':
        Osoi.staffLogout().then(function () {
          window.location.assign('staff-login.html')
        })
        break
      case 'order-status':
        runUpdate(function () {
          return Osoi.staffUpdateOrder({ id: id, status: value })
        }, 'order-' + id)
        break
      case 'order-paid':
        runUpdate(function () {
          return Osoi.staffUpdateOrder({ id: id, paymentStatus: 'paid' })
        }, 'order-' + id)
        break
      case 'menu-add':
        state.deleteId = ''
        state.menuEditor = Object.assign({}, emptyMenuItem)
        render()
        break
      case 'menu-close':
        state.menuEditor = null
        render()
        break
      case 'menu-edit':
        state.deleteId = ''
        state.menuEditor = Object.assign(
          {},
          state.data.menu.find(function (m) {
            return m.id === id
          }),
        )
        render()
        break
      case 'menu-delete':
        state.menuEditor = null
        state.deleteId = id
        render()
        break
      case 'menu-delete-cancel':
        state.deleteId = ''
        render()
        break
      case 'menu-delete-yes':
        deleteMenuItem(id)
        break
      case 'qty-inc':
        state.orderItems[id] = Math.min(20, (state.orderItems[id] || 0) + 1)
        render()
        break
      case 'qty-dec':
        state.orderItems[id] = Math.max(0, (state.orderItems[id] || 0) - 1)
        render()
        break
    }
  })

  // Toggle "available" pada senarai menu
  root.addEventListener('change', function (event) {
    var el = event.target
    if (el.dataset && el.dataset.act === 'menu-toggle') {
      var id = el.dataset.id
      var checked = el.checked
      runUpdate(function () {
        return Osoi.staffToggleMenu(id, checked)
      }, 'menu-' + id)
    }
  })

  // Medan borang (state sentiasa disegerakkan; render semula hanya bila perlu)
  root.addEventListener('input', function (event) {
    var el = event.target
    var field = el.dataset && el.dataset.field
    if (!field) return

    if (state.menuEditor && ['name', 'description', 'category', 'price', 'imageStyle', 'active'].indexOf(field) >= 0) {
      if (field === 'active') state.menuEditor.active = el.checked
      else if (field === 'price') state.menuEditor.price = Number(el.value)
      else state.menuEditor[field] = el.value
      return
    }

    if (field === 'orderCustomer') {
      state.orderCustomer = el.value
      if (el.value) state.walkInName = ''
      render()
    } else if (field === 'walkInName') {
      state.walkInName = el.value
    } else if (field === 'orderType') {
      state.orderType = el.value
    } else if (field === 'orderNotes') {
      state.orderNotes = el.value
    }
  })

  root.addEventListener('submit', function (event) {
    var form = event.target.closest('[data-form]')
    if (!form) return
    event.preventDefault()
    if (form.dataset.form === 'menu') saveMenuItem()
    if (form.dataset.form === 'order') createCounterOrder()
  })

  // Pesanan baru dari tab pelanggan muncul terus
  Osoi.onChange(function () {
    var a = document.activeElement
    var typing = a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)
    if (!typing) loadDashboard()
  })

  render()
  loadDashboard()
})()