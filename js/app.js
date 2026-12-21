/* ============================================================
   Osoi Bar — app pelanggan (vanilla JS)
   Skrin: Home, Menu, Cart, Rewards, Account
   ============================================================ */
;(function () {
  'use strict'

  var root = document.getElementById('root')

  // ---------- OneSignal Push ----------
  var WORKER_URL = 'https://osoi-notify.osoibar.workers.dev'

  function syncOneSignalUser(user) {
    window.OneSignalDeferred = window.OneSignalDeferred || []
    window.OneSignalDeferred.push(async function (OneSignal) {
      var uid = user && (user.uid || user.id || user.email)
      if (uid) {
        await OneSignal.login(String(uid))
      } else {
        await OneSignal.logout()
      }
    })
  }

  async function notifyStaffNewOrder(orderId, itemSummary) {
    try {
      await fetch(WORKER_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'new_order',
          orderId: orderId,
          itemSummary: itemSummary,
        }),
      })
    } catch (err) {
      console.error('Gagal hantar noti ke staf:', err)
    }
  }

  // ---------- Helper ----------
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
  function paintIcons() {
    if (window.lucide) window.lucide.createIcons()
  }
  function money(n) {
    return Number(n).toFixed(2)
  }

  // ---------- State ----------
  var state = {
    active: 'home',
    category: 'All',
    query: '',
    searchOpen: false,
    orderType: 'pickup',
    cart: {},
    user: Osoi.currentUser(),
    submittingOrder: false,
    // account
    mode: 'login',
    busy: false,
    editing: false,
    orders: null,
  }
  var noticeTimer = null

  var navItems = [
    { id: 'home', label: 'Home', icon: 'home' },
    { id: 'menu', label: 'Menu', icon: 'coffee' },
    { id: 'cart', label: 'Cart', icon: 'shopping-cart' },
    { id: 'rewards', label: 'Rewards', icon: 'gift' },
    { id: 'account', label: 'Account', icon: 'user-round' },
  ]

  function products() {
    return Osoi.getPublicMenu()
  }
  function categories() {
    var seen = []
    products().forEach(function (p) {
      if (seen.indexOf(p.category) < 0) seen.push(p.category)
    })
    return ['All'].concat(seen)
  }
  function filteredProducts() {
    var q = state.query.toLowerCase()
    return products().filter(function (p) {
      var okCat = state.category === 'All' || p.category === state.category
      return okCat && p.name.toLowerCase().includes(q)
    })
  }
  function cartCount() {
    return Object.keys(state.cart).reduce(function (s, id) {
      return s + state.cart[id]
    }, 0)
  }
  function cartTotal() {
    var list = products()
    return Object.keys(state.cart).reduce(function (sum, id) {
      var p = list.find(function (x) {
        return x.id === id
      })
      return sum + (p ? p.price : 0) * state.cart[id]
    }, 0)
  }

  // ---------- Toast ----------
  function showNotice(message) {
    var slot = document.getElementById('toast')
    slot.innerHTML = '<div class="toast" role="status">' + esc(message) + '</div>'
    clearTimeout(noticeTimer)
    noticeTimer = setTimeout(function () {
      slot.innerHTML = ''
    }, 2600)
  }

  // ---------- Komponen kecil ----------
  function brand(compact) {
    return (
      '<div class="brand ' +
      (compact ? 'brand--compact' : '') +
      '" aria-label="Osoi Bar"><span>OSOI</span><span>BAR!</span></div>'
    )
  }
  function screenHeader(eyebrow, title, action) {
    return (
      '<header class="screen-header"><div>' +
      (eyebrow ? '<p class="eyebrow">' + esc(eyebrow) + '</p>' : '') +
      '<h1>' +
      esc(title) +
      '</h1></div>' +
      (action || '') +
      '</header>'
    )
  }
  function artwork(product, className) {
    return (
      '<div class="' +
      className +
      ' product-image--' +
      esc(product.imageStyle) +
      '" role="img" aria-label="' +
      esc(product.name) +
      '"></div>'
    )
  }

  // ---------- Skrin ----------
  function homeScreen() {
    return (
      '<section class="home-screen screen">' +
      '<div class="home-orb orb-one"></div><div class="home-orb orb-two"></div>' +
      '<div class="home-copy">' +
      '<p class="eyebrow">Slow coffee, good company</p>' +
      '<h1>Your daily pause,<br />poured fresh.</h1>' +
      '<p>Espresso, matcha and small rituals made for unhurried days.</p>' +
      '<button class="primary-button" data-act="goto" data-screen="menu">Order a drink ' +
      icon('chevron-right') +
      '</button></div>' +
      '<div class="hero-mark">' +
      brand(false) +
      '<span>coffee • matcha • good days</span></div>' +
      '<div class="home-footer"><span>OPEN DAILY</span><span>8 AM — 10 PM</span></div>' +
      '</section>'
    )
  }

  function productCards(list) {
    if (!list.length) {
      return (
        '<div class="empty-state">' +
        icon('coffee') +
        '<h2>No drinks found</h2>' +
        '<p>Try another search, or ask staff to add menu items in Admin.</p></div>'
      )
    }
    return list
      .map(function (p) {
        return (
          '<article class="product-card">' +
          artwork(p, 'product-image') +
          '<div class="product-content">' +
          '<span class="product-category">' +
          esc(p.category) +
          '</span><h2>' +
          esc(p.name) +
          '</h2><p>' +
          esc(p.description) +
          '</p>' +
          '<div class="product-bottom"><strong>RM ' +
          money(p.price) +
          '</strong>' +
          '<button data-act="add" data-id="' +
          esc(p.id) +
          '" aria-label="Add ' +
          esc(p.name) +
          ' to cart">' +
          icon('plus') +
          '</button></div></div></article>'
        )
      })
      .join('')
  }

  function menuScreen() {
    var chips = categories()
      .map(function (c) {
        return (
          '<button class="' +
          (state.category === c ? 'chip is-active' : 'chip') +
          '" data-act="category" data-value="' +
          esc(c) +
          '">' +
          esc(c) +
          '</button>'
        )
      })
      .join('')
    return (
      '<section class="screen">' +
      screenHeader(
        'Pick your pause',
        'Our menu',
        '<button class="icon-button" data-act="toggle-search" aria-label="Search menu">' +
          icon(state.searchOpen ? 'x' : 'search') +
          '</button>',
      ) +
      (state.searchOpen
        ? '<label class="search-field">' +
          icon('search') +
          '<input id="search-input" value="' +
          esc(state.query) +
          '" placeholder="Search drinks" /></label>'
        : '') +
      '<div class="category-row" aria-label="Drink categories">' +
      chips +
      '</div>' +
      '<div class="menu-grid" id="menu-grid">' +
      productCards(filteredProducts()) +
      '</div></section>'
    )
  }

  function cartScreen() {
    var list = products()
    var items = Object.keys(state.cart)
      .map(function (id) {
        var p = list.find(function (x) {
          return x.id === id
        })
        return p ? Object.assign({}, p, { qty: state.cart[id] }) : null
      })
      .filter(Boolean)
    var total = cartTotal()

    var seg = [
      ['pickup', 'Pickup'],
      ['dine-in', 'Dine-in'],
    ]
      .map(function (o) {
        return (
          '<button class="' +
          (state.orderType === o[0] ? 'is-active' : '') +
          '" data-act="order-type" data-value="' +
          o[0] +
          '">' +
          o[1] +
          '</button>'
        )
      })
      .join('')

    var body
    if (items.length) {
      body =
        '<div class="cart-list">' +
        items
          .map(function (item) {
            return (
              '<article class="cart-item">' +
              artwork(item, 'cart-thumb') +
              '<div class="cart-item-copy"><h2>' +
              esc(item.name) +
              '</h2><p>' +
              esc(item.category) +
              '</p><strong>RM ' +
              money(item.price) +
              '</strong></div>' +
              '<div class="quantity">' +
              '<button data-act="dec" data-id="' +
              esc(item.id) +
              '" aria-label="Remove one ' +
              esc(item.name) +
              '">' +
              icon('minus') +
              '</button><span>' +
              item.qty +
              '</span>' +
              '<button class="quantity-add" data-act="inc" data-id="' +
              esc(item.id) +
              '" aria-label="Add one ' +
              esc(item.name) +
              '">' +
              icon('plus') +
              '</button></div></article>'
            )
          })
          .join('') +
        '</div>' +
        '<div class="payment-section"><p class="eyebrow">Payment / Bayaran</p><h2>Bayar di kaunter</h2>' +
        '<div class="payment-counter">' +
        icon('wallet-cards', 'aria-hidden="true"') +
        '<span><strong>Pay at counter</strong><small>Tunjukkan nombor pesanan anda. Pesanan selesai selepas staf mengesahkan bayaran.</small></span></div></div>' +
        '<div class="summary-card">' +
        '<div><span>Subtotal</span><span>RM ' +
        money(total) +
        '</span></div>' +
        '<div><span>Service fee</span><span>RM 0.00</span></div>' +
        '<div class="summary-total"><strong>Total</strong><strong>RM ' +
        money(total) +
        '</strong></div>' +
        '<button class="primary-button checkout-button" data-act="checkout" ' +
        (state.submittingOrder ? 'disabled' : '') +
        '>' +
        (state.submittingOrder ? 'Placing order…' : 'Place order') +
        ' ' +
        icon('shopping-bag') +
        '</button></div>'
    } else {
      body =
        '<div class="empty-state cart-empty">' +
        icon('shopping-cart') +
        '<h2>Your cart is taking a break</h2>' +
        '<p>Add a drink and we’ll prepare it fresh.</p>' +
        '<button class="primary-button" data-act="goto" data-screen="menu">Browse menu</button></div>'
    }

    return (
      '<section class="screen">' +
      screenHeader('Almost yours', 'Your order') +
      '<div class="segmented-control">' +
      seg +
      '</div>' +
      body +
      '</section>'
    )
  }

  function rewardsScreen() {
    var user = state.user
    var stamps = user ? user.stamps : 0
    var cycle = stamps % 8
    var vouchers = Math.floor(stamps / 8)
    var grid = ''
    for (var i = 0; i < 8; i++) {
      grid += '<div class="' + (i < cycle ? 'stamp is-earned' : 'stamp') + '">' + icon('coffee') + '</div>'
    }
    var left = 8 - cycle
    return (
      '<section class="screen">' +
      screenHeader('Sip, stamp, repeat', 'Rewards') +
      '<div class="member-intro">' +
      brand(true) +
      '<div><h2>' +
      (user ? esc(user.name) + "'s club" : 'Osoi Club') +
      '</h2><p>' +
      (user ? 'Every drink earns a stamp.' : 'Sign in to collect stamps and rewards.') +
      '</p></div></div>' +
      '<div class="stamp-card"><div class="stamp-card-top"><span>YOUR STAMPS</span><strong>' +
      cycle +
      ' / 8</strong></div>' +
      '<div class="stamp-grid">' +
      grid +
      '</div><p>' +
      (user
        ? left + ' more drink' + (left === 1 ? '' : 's') + ' until your next reward.'
        : 'Your progress appears here after sign in.') +
      '</p></div>' +
      '<h2 class="section-title">Your vouchers</h2>' +
      '<article class="voucher"><div><span>' +
      (vouchers ? 'READY TO USE' : 'NEXT TREAT') +
      '</span><h3>10% off any drink</h3><p>' +
      (vouchers
        ? vouchers + ' voucher' + (vouchers === 1 ? '' : 's') + ' available'
        : 'Unlock after 8 stamps') +
      '</p></div>' +
      icon('gift') +
      '</article></section>'
    )
  }

  function accountScreen() {
    var user = state.user
    if (!user) {
      var login = state.mode === 'login'
      return (
        '<section class="screen auth-screen">' +
        screenHeader('Your Osoi', login ? 'Welcome back' : 'Join the club') +
        '<div class="auth-card"><div class="auth-tabs">' +
        '<button class="' +
        (login ? 'is-active' : '') +
        '" data-act="mode" data-value="login">Log in</button>' +
        '<button class="' +
        (!login ? 'is-active' : '') +
        '" data-act="mode" data-value="signup">Create account</button></div>' +
        '<form class="auth-form" data-form="auth">' +
        (!login
          ? '<label>Name<input name="name" required maxlength="80" autocomplete="name" /></label>' +
            '<label>Phone<input name="phone" required maxlength="24" autocomplete="tel" /></label>'
          : '') +
        (login
          ? '<label>Email or phone<input name="email" type="text" required autocomplete="username" placeholder="you@example.com or 0123456789" /></label>'
          : '<label>Email<input name="email" type="email" required autocomplete="email" /></label>') +
        '<label>Password<input name="password" type="password" required minlength="8" maxlength="128" autocomplete="' +
        (login ? 'current-password' : 'new-password') +
        '" /></label>' +
        (login
          ? '<button type="button" class="link-button" data-act="forgot-password" style="align-self:flex-end;background:none;border:0;color:var(--accent,#c81e1e);font-size:13px;cursor:pointer;padding:0;margin-top:-6px">Forgot password?</button>'
          : '') +
        '<button class="primary-button">' +
        (login ? 'Log in' : 'Create account') +
        '</button></form>' +
        '<p class="auth-note">Customer accounts are separate from staff Admin access.</p>' +
        '<a class="admin-link" href="staff-login.html">Staff login ' +
        icon('chevron-right') +
        '</a></div></section>'
      )
    }

    var initials = user.name
      .split(' ')
      .map(function (part) {
        return part[0]
      })
      .join('')
      .slice(0, 2)
      .toUpperCase()

    var ordersHtml = ''
    if (state.orders) {
      ordersHtml =
        '<div class="order-history">' +
        (state.orders.length
          ? state.orders
              .map(function (o) {
                return (
                  '<article><div><strong>Order #' +
                  esc(String(o.id).slice(-6)) +
                  '</strong><span>' +
                  esc(new Date(o.createdAt).toLocaleDateString()) +
                  '</span></div><div><span class="status-pill">' +
                  esc(o.status) +
                  '</span><strong>RM ' +
                  money(o.total) +
                  '</strong></div></article>'
                )
              })
              .join('')
          : '<p class="orders-empty">No orders yet. Your first drink awaits.</p>') +
        '</div>'
    }

    return (
      '<section class="screen">' +
      screenHeader(
        'Good to see you',
        'Account',
        '<button class="icon-button" data-act="toggle-edit" aria-label="Edit account">' +
          icon(state.editing ? 'x' : 'settings') +
          '</button>',
      ) +
      (state.editing
        ? '<form class="profile-edit auth-form" data-form="profile">' +
          '<label>Name<input name="name" value="' +
          esc(user.name) +
          '" required maxlength="80" /></label>' +
          '<label>Phone<input name="phone" value="' +
          esc(user.phone) +
          '" maxlength="24" /></label>' +
          '<button class="primary-button">Save profile</button></form>'
        : '<div class="profile-card"><div class="avatar">' +
          esc(initials || 'OB') +
          '</div><div><h2>' +
          esc(user.name) +
          '</h2><p>' +
          esc(user.email) +
          '</p>' +
          (user.phone ? '<p>' + esc(user.phone) + '</p>' : '') +
          '</div></div>') +
      '<div class="rank-card">' +
      brand(true) +
      '<div><span>MEMBER RANK</span><h2>' +
      (user.points >= 200 ? 'Gold' : user.points >= 80 ? 'Regular' : 'New') +
      '</h2><p><strong>' +
      user.points +
      '</strong> points</p></div></div>' +
      '<h2 class="section-title">My purchase</h2>' +
      '<button class="account-row" data-act="load-orders"><span>' +
      icon('shopping-bag') +
      ' Orders</span>' +
      icon('chevron-right') +
      '</button>' +
      ordersHtml +
      '<button class="account-row danger-row" data-act="logout"><span>' +
      icon('log-out') +
      ' Log out</span></button>' +
      '<a class="admin-link" href="staff-login.html">Staff? Log in to Admin ' +
      icon('chevron-right') +
      '</a></section>'
    )
  }

  // ---------- Render ----------
  function renderNav() {
    var count = cartCount()
    document.getElementById('nav').innerHTML = navItems
      .map(function (n) {
        var on = state.active === n.id
        return (
          '<button class="' +
          (on ? 'nav-item is-active' : 'nav-item') +
          '" data-act="nav" data-screen="' +
          n.id +
          '" aria-label="' +
          n.label +
          '"' +
          (on ? ' aria-current="page"' : '') +
          '><span class="nav-icon-wrap">' +
          icon(n.icon, 'stroke-width="' + (on ? 2.6 : 2) + '"') +
          (n.id === 'cart' && count > 0 ? '<span class="cart-badge">' + count + '</span>' : '') +
          '</span><span>' +
          n.label +
          '</span></button>'
        )
      })
      .join('')
    paintIcons()
  }

  function renderPage() {
    var html = ''
    switch (state.active) {
      case 'home':
        html = homeScreen()
        break
      case 'menu':
        html = menuScreen()
        break
      case 'cart':
        html = cartScreen()
        break
      case 'rewards':
        html = rewardsScreen()
        break
      case 'account':
        html = accountScreen()
        break
    }
    document.getElementById('page').innerHTML = html
    paintIcons()
  }

  function renderAll() {
    renderPage()
    renderNav()
  }

  function setActive(screen) {
    state.active = screen
    renderAll()
  }

  // ---------- Aksi ----------
  function updateCart(id, amount) {
    var next = Math.max(0, Math.min(20, (state.cart[id] || 0) + amount))
    if (next === 0) delete state.cart[id]
    else state.cart[id] = next
  }

  async function checkout() {
    if (!state.user) {
      showNotice('Sign in to place your order')
      setActive('account')
      return
    }
    state.submittingOrder = true
    renderPage()
    try {
      var list = products()
      var itemSummary = Object.keys(state.cart)
        .map(function (id) {
          var p = list.find(function (x) {
            return x.id === id
          })
          return p ? state.cart[id] + 'x ' + p.name : ''
        })
        .filter(Boolean)
        .join(', ')

      var result = await Osoi.placeOrder({
        items: Object.keys(state.cart).map(function (id) {
          return { product: id, quantity: state.cart[id] }
        }),
        orderType: state.orderType,
      })

      notifyStaffNewOrder(String(result.id), itemSummary)

      state.cart = {}
      state.user = Osoi.currentUser()
      showNotice('Order #' + String(result.id) + ' received')
      state.submittingOrder = false
      setActive('account')
    } catch (error) {
      state.submittingOrder = false
      showNotice(error instanceof Error ? error.message : 'Unable to place order')
      renderAll()
    }
  }

  async function submitAuth(form) {
    var btn = form.querySelector('button')
    var data = new FormData(form)
    var payload = {
      email: data.get('email'),
      password: data.get('password'),
      name: data.get('name'),
      phone: data.get('phone'),
    }
    var original = btn.textContent
    btn.disabled = true
    btn.textContent = 'Please wait…'
    try {
      state.user = state.mode === 'signup' ? await Osoi.signup(payload) : await Osoi.login(payload)
      syncOneSignalUser(state.user)
      showNotice(state.mode === 'signup' ? 'Welcome to Osoi Club' : 'Welcome back')
      renderAll()
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Unable to sign in')
      btn.disabled = false
      btn.textContent = original
    }
  }

  async function saveProfile(form) {
    var btn = form.querySelector('button')
    var data = new FormData(form)
    btn.disabled = true
    btn.textContent = 'Saving…'
    try {
      state.user = await Osoi.updateAccount({ name: data.get('name'), phone: data.get('phone') })
      state.editing = false
      showNotice('Profile updated')
      renderPage()
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Unable to save profile')
      btn.disabled = false
      btn.textContent = 'Save profile'
    }
  }

  async function loadOrders() {
    try {
      state.orders = await Osoi.listMyOrders()
      renderPage()
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Unable to load orders')
    }
  }

  async function logout() {
    await Osoi.logout()
    state.user = null
    syncOneSignalUser(null)
    state.orders = null
    state.editing = false
    showNotice('Signed out')
    renderAll()
  }

  async function forgotPassword() {
    var input = document.querySelector('.auth-form input[name="email"]')
    var identifier = input ? input.value.trim() : ''
    if (!identifier) {
      showNotice('Enter your email or phone first')
      if (input) input.focus()
      return
    }
    try {
      var email = await Osoi.resetPassword(identifier)
      showNotice('Reset link sent to ' + email)
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Unable to send reset email')
    }
  }

  // ---------- Event delegation ----------
  root.addEventListener('click', function (event) {
    var el = event.target.closest('[data-act]')
    if (!el) return
    var act = el.dataset.act
    var id = el.dataset.id
    var value = el.dataset.value

    switch (act) {
      case 'nav':
      case 'goto':
        setActive(el.dataset.screen)
        break
      case 'toggle-search':
        state.searchOpen = !state.searchOpen
        renderPage()
        if (state.searchOpen) {
          var input = document.getElementById('search-input')
          if (input) input.focus()
        }
        break
      case 'category':
        state.category = value
        renderPage()
        break
      case 'add':
        updateCart(id, 1)
        renderNav()
        showNotice('Added to your order')
        break
      case 'inc':
        updateCart(id, 1)
        renderAll()
        break
      case 'dec':
        updateCart(id, -1)
        renderAll()
        break
      case 'order-type':
        state.orderType = value
        renderPage()
        break
      case 'checkout':
        checkout()
        break
      case 'mode':
        state.mode = value
        renderPage()
        break
      case 'toggle-edit':
        state.editing = !state.editing
        renderPage()
        break
      case 'load-orders':
        loadOrders()
        break
      case 'logout':
        logout()
        break
      case 'forgot-password':
        forgotPassword()
        break
    }
  })

  root.addEventListener('submit', function (event) {
    var form = event.target.closest('[data-form]')
    if (!form) return
    event.preventDefault()
    if (form.dataset.form === 'auth') submitAuth(form)
    if (form.dataset.form === 'profile') saveProfile(form)
  })

  root.addEventListener('input', function (event) {
    if (event.target.id === 'search-input') {
      state.query = event.target.value
      // kemas kini senarai sahaja supaya fokus input tak hilang
      document.getElementById('menu-grid').innerHTML = productCards(filteredProducts())
      paintIcons()
    }
  })

  // Sync antara tab (cth. staf ubah menu / status order)
  Osoi.onChange(function () {
    state.user = Osoi.currentUser()
    var a = document.activeElement
    var typing = a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)
    if (!typing) {
      if (state.active === 'account' && state.orders && state.user) {
        Osoi.listMyOrders().then(function (o) {
          state.orders = o
          renderPage()
        })
      } else {
        renderAll()
      }
    }
  })

  // ---------- Mula ----------
  root.innerHTML =
    '<div class="app-shell">' +
    '<main class="page" id="page"></main>' +
    '<nav class="bottom-nav" aria-label="Primary navigation" id="nav"></nav>' +
    '<div id="toast"></div></div>'
  renderAll()
  syncOneSignalUser(state.user)
})()
