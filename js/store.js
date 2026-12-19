/* ============================================================
   Osoi Bar — Backend Firebase Firestore (Real-time)
   Menggantikan localStorage dengan cloud database (osoi-bar-app)
   ============================================================ */
(function () {
  'use strict'

  // ---- Tetapan (boleh ubah) -------------------------------------------
  var STAFF_ACCOUNT = { username: 'osoibar', password: 'osoibar123', name: 'Osoi Bar Staff' }
  var CUSTOMER_SESSION_MS = 1000 * 60 * 60 * 24 * 30 // 30 hari
  var STAFF_SESSION_MS = 1000 * 60 * 60 * 12 // 12 jam
  // ---------------------------------------------------------------------

  var USER_SESSION_KEY = 'osoi.session.user'
  var STAFF_SESSION_KEY = 'osoi.session.staff'
  var CATEGORIES = ['Espresso', 'Matcha', 'Chocolate', 'Tea', 'Seasonal']
  var IMAGE_STYLES = ['americano', 'latte', 'matcha', 'chocolate']
  var ORDER_TYPES = ['pickup', 'dine-in']

  // Konfigurasi Firebase osoi-bar-app
  var FIREBASE_CONFIG = {
    apiKey: 'AIzaSyA-8LjgUlnGJ8x82jILeAxIr-ACASxI9cY',
    authDomain: 'osoi-bar-app.firebaseapp.com',
    projectId: 'osoi-bar-app',
    storageBucket: 'osoi-bar-app.firebasestorage.app',
    messagingSenderId: '864105916232',
    appId: '1:864105916232:web:04e728ea817628107eb57d',
    measurementId: 'G-MM75NQDFGQ',
  }

  // Cache memori tempatan (sentiasa dikemas kini secara real-time dari Firestore)
  var cache = { menu: [], users: [], orders: [] }
  var listeners = []
  var fbReady = null
  var fb = null

  function emitChange() {
    listeners.forEach(function (cb) {
      try {
        cb()
      } catch (e) {}
    })
  }

  var SEED_MENU = [
    ['Americano', 'Espresso', 8, 'americano', 'Double shot espresso topped with hot water. Clean and bold.'],
    ['Iced Americano', 'Espresso', 9, 'americano', 'Double shot over ice. Sharp, cold and refreshing.'],
    ['Latte', 'Espresso', 11, 'latte', 'Espresso with silky steamed milk.'],
    ['Spanish Latte', 'Espresso', 12, 'latte', 'Espresso, milk and a touch of sweet condensed milk.'],
    ['Matcha Latte', 'Matcha', 13, 'matcha', 'Ceremonial-style matcha whisked with milk.'],
    ['Strawberry Matcha', 'Matcha', 15, 'matcha', 'Matcha over strawberry milk. Sweet, creamy and bright.'],
    ['Hot Chocolate', 'Chocolate', 12, 'chocolate', 'Rich dark chocolate with steamed milk.'],
    ['Iced Chocolate', 'Chocolate', 12, 'chocolate', 'Dark chocolate over ice and cold milk.'],
  ]

  // ---- Muat Firebase SDK secara dinamik & sambung real-time -----------
  function initFirebase() {
    if (fbReady) return fbReady
    fbReady = (async function () {
      var appMod = await import('https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js')
      var fsMod = await import('https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js')
      var app = appMod.initializeApp(FIREBASE_CONFIG)
      var db = fsMod.getFirestore(app)
      fb = { db: db, fs: fsMod }

      // Real-time listener: Menu
      fsMod.onSnapshot(fsMod.collection(db, 'menu'), function (snap) {
        if (snap.empty) {
          seedMenuIfEmpty()
          return
        }
        cache.menu = snap.docs.map(function (d) {
          return Object.assign({ id: d.id }, d.data())
        })
        emitChange()
      })

      // Real-time listener: Users
      fsMod.onSnapshot(fsMod.collection(db, 'users'), function (snap) {
        cache.users = snap.docs.map(function (d) {
          return Object.assign({ id: d.id }, d.data())
        })
        emitChange()
      })

      // Real-time listener: Orders
      fsMod.onSnapshot(fsMod.collection(db, 'orders'), function (snap) {
        cache.orders = snap.docs.map(function (d) {
          return Object.assign({ id: d.id }, d.data())
        })
        emitChange()
      })

      // Ambil snapshot awal supaya fungsi pertama terus ada data
      var [mSnap, uSnap, oSnap] = await Promise.all([
        fsMod.getDocs(fsMod.collection(db, 'menu')),
        fsMod.getDocs(fsMod.collection(db, 'users')),
        fsMod.getDocs(fsMod.collection(db, 'orders')),
      ])
      if (mSnap.empty) {
        await seedMenuIfEmpty()
      } else {
        cache.menu = mSnap.docs.map(function (d) {
          return Object.assign({ id: d.id }, d.data())
        })
      }
      cache.users = uSnap.docs.map(function (d) {
        return Object.assign({ id: d.id }, d.data())
      })
      cache.orders = oSnap.docs.map(function (d) {
        return Object.assign({ id: d.id }, d.data())
      })
      emitChange()
    })()
    return fbReady
  }

  var seeding = false
  async function seedMenuIfEmpty() {
    if (seeding || !fb) return
    seeding = true
    try {
      var t = Date.now()
      var writes = SEED_MENU.map(function (m, i) {
        var id = uid()
        return fb.fs.setDoc(fb.fs.doc(fb.db, 'menu', id), {
          name: m[0],
          category: m[1],
          price: m[2],
          imageStyle: m[3],
          description: m[4],
          active: true,
          createdAt: new Date(t + i).toISOString(),
        })
      })
      await Promise.all(writes)
    } finally {
      seeding = false
    }
  }

  var uid = function () {
    var a = new Uint8Array(12)
    ;(window.crypto || window.msCrypto).getRandomValues(a)
    return Array.prototype.map
      .call(a, function (b) {
        return ('0' + b.toString(16)).slice(-2)
      })
      .join('')
  }

  var now = function () {
    return new Date().toISOString()
  }

  // ---- Hash kata laluan -----------------------------------------------
  function fallbackHash(str) {
    var h = 5381
    for (var i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0
    return 'f' + (h >>> 0).toString(16)
  }
  async function hashPassword(email, password) {
    var text = 'osoi:' + email + ':' + password
    try {
      if (window.crypto && window.crypto.subtle) {
        var buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
        return Array.prototype.map
          .call(new Uint8Array(buf), function (b) {
            return ('0' + b.toString(16)).slice(-2)
          })
          .join('')
      }
    } catch (e) {}
    return fallbackHash(text)
  }

  // ---- Helper ---------------------------------------------------------
  var cleanText = function (v, max) {
    return typeof v === 'string' ? v.trim().slice(0, max) : ''
  }
  var fail = function (message) {
    throw new Error(message)
  }
  var publicUser = function (u) {
    return u
      ? { id: u.id, email: u.email, name: u.name, phone: u.phone || '', points: u.points || 0, stamps: u.stamps || 0 }
      : null
  }
  var byNewest = function (a, b) {
    return b.createdAt < a.createdAt ? -1 : b.createdAt > a.createdAt ? 1 : 0
  }

  // ---- Sesi (kekal di localStorage peranti) ---------------------------
  function setSession(key, value, ms) {
    localStorage.setItem(key, JSON.stringify({ value: value, exp: Date.now() + ms }))
  }
  function getSession(key) {
    try {
      var s = JSON.parse(localStorage.getItem(key) || 'null')
      if (!s || s.exp < Date.now()) {
        localStorage.removeItem(key)
        return null
      }
      return s.value
    } catch (e) {
      return null
    }
  }
  function currentUserRecord() {
    var id = getSession(USER_SESSION_KEY)
    if (!id) return null
    return cache.users.find(function (u) { return u.id === id }) || null
  }
  function requireStaff() {
    if (!getSession(STAFF_SESSION_KEY)) fail('Staff login required.')
  }

  // ---- Logik pesanan --------------------------------------------------
  async function createOrderInDb(input) {
    await initFirebase()
    var customerId = input.customer || null
    var walkIn = typeof input.walkInCustomerName === 'string' ? input.walkInCustomerName.trim() : ''
    if (customerId === null && !walkIn) fail('Choose a customer or enter a walk-in customer name.')

    var submitted = Array.isArray(input.items) ? input.items : []
    if (submitted.length < 1 || submitted.length > 20) fail('An order must contain between 1 and 20 items.')

    var items = submitted.map(function (s) {
      var qty = Number(s.quantity)
      if (!s.product || !Number.isInteger(qty) || qty < 1 || qty > 20) fail('One or more order items are invalid.')
      var product = cache.menu.find(function (m) { return m.id === s.product })
      if (!product || !product.active) fail('A selected menu item is unavailable.')
      var unitPrice = Number(product.price)
      return {
        product: product.id,
        productName: product.name,
        unitPrice: unitPrice,
        quantity: qty,
        lineTotal: unitPrice * qty,
      }
    })

    var subtotal = items.reduce(function (sum, i) { return sum + i.lineTotal }, 0)
    var id = uid()
    var order = {
      id: id,
      customer: customerId,
      walkInCustomerName: customerId ? null : walkIn || null,
      items: items,
      orderType: input.orderType,
      paymentMethod: 'counter',
      subtotal: subtotal,
      total: subtotal,
      status: 'received',
      paymentStatus: 'unpaid',
      notes: input.notes || null,
      createdAt: now(),
      updatedAt: now(),
    }

    await fb.fs.setDoc(fb.fs.doc(fb.db, 'orders', id), order)

    // Ganjaran: 1 point setiap RM1, 1 stamp setiap minuman
    if (customerId) {
      var customer = cache.users.find(function (u) { return u.id === customerId })
      if (customer) {
        var count = items.reduce(function (s, i) { return s + i.quantity }, 0)
        var newPoints = Number(customer.points || 0) + Math.floor(order.total)
        var newStamps = Number(customer.stamps || 0) + count
        await fb.fs.updateDoc(fb.fs.doc(fb.db, 'users', customerId), {
          points: newPoints,
          stamps: newStamps,
        })
      }
    }
    return order
  }

  function validateMenu(body) {
    var price = typeof body.price === 'number' ? body.price : Number(body.price)
    if (!isFinite(price) || price < 0 || price > 1000) fail('Price must be between RM 0 and RM 1,000.')
    if (CATEGORIES.indexOf(body.category) < 0) fail('Choose a valid category.')
    if (IMAGE_STYLES.indexOf(body.imageStyle) < 0) fail('Choose a valid artwork style.')
    if (typeof body.active !== 'boolean') fail('Availability must be selected.')
    var text = function (value, label, max) {
      if (typeof value !== 'string' || !value.trim()) fail(label + ' is required.')
      var t = value.trim()
      if (t.length > max) fail(label + ' is too long.')
      return t
    }
    return {
      name: text(body.name, 'Drink name', 80),
      description: text(body.description, 'Description', 240),
      category: body.category,
      price: Math.round(price * 100) / 100,
      imageStyle: body.imageStyle,
      active: body.active,
    }
  }

  // Mulakan sambungan Firebase sebaik sahaja fail dimuatkan
  initFirebase()

  // ====================================================================
  //  API awam (kekal serasi sepenuhnya dengan app.js & staff.js)
  // ====================================================================
  var Osoi = {
    STAFF_USERNAME: STAFF_ACCOUNT.username,

    onChange: function (cb) {
      listeners.push(cb)
      window.addEventListener('storage', function (e) {
        if (e.key === USER_SESSION_KEY || e.key === STAFF_SESSION_KEY) cb()
      })
    },

    getPublicMenu: function () {
      return cache.menu
        .filter(function (m) { return m.active })
        .sort(function (a, b) { return a.createdAt < b.createdAt ? -1 : 1 })
        .map(function (m) {
          return {
            id: m.id,
            name: m.name,
            category: m.category,
            price: m.price,
            description: m.description,
            imageStyle: m.imageStyle || 'americano',
          }
        })
    },

    currentUser: function () {
      return publicUser(currentUserRecord())
    },

    signup: async function (body) {
      await initFirebase()
      var email = cleanText(body.email, 160).toLowerCase()
      var password = typeof body.password === 'string' ? body.password : ''
      var name = cleanText(body.name, 80)
      if (!email.includes('@') || password.length < 8 || password.length > 128)
        fail('Enter a valid email and a password of at least 8 characters.')
      if (!name) fail('Name is required.')
      if (cache.users.some(function (u) { return u.email === email }))
        fail('Unable to sign in. Check your details and try again.')
      var id = uid()
      var user = {
        id: id,
        email: email,
        name: name,
        phone: cleanText(body.phone, 24),
        points: 0,
        stamps: 0,
        passwordHash: await hashPassword(email, password),
        createdAt: now(),
      }
      await fb.fs.setDoc(fb.fs.doc(fb.db, 'users', id), user)
      cache.users.push(user)
      setSession(USER_SESSION_KEY, id, CUSTOMER_SESSION_MS)
      emitChange()
      return publicUser(user)
    },

    login: async function (body) {
      await initFirebase()
      var email = cleanText(body.email, 160).toLowerCase()
      var password = typeof body.password === 'string' ? body.password : ''
      if (!email.includes('@') || password.length < 8 || password.length > 128)
        fail('Enter a valid email and a password of at least 8 characters.')
      var user = cache.users.find(function (u) { return u.email === email })
      var hash = await hashPassword(email, password)
      if (!user || user.passwordHash !== hash) fail('Unable to sign in. Check your details and try again.')
      setSession(USER_SESSION_KEY, user.id, CUSTOMER_SESSION_MS)
      emitChange()
      return publicUser(user)
    },

    logout: async function () {
      localStorage.removeItem(USER_SESSION_KEY)
      emitChange()
    },

    updateAccount: async function (body) {
      await initFirebase()
      var user = currentUserRecord()
      if (!user) fail('Please sign in first.')
      var name = cleanText(body.name, 80)
      var phone = cleanText(body.phone, 24)
      if (!name) fail('Name is required.')
      await fb.fs.updateDoc(fb.fs.doc(fb.db, 'users', user.id), { name: name, phone: phone })
      user.name = name
      user.phone = phone
      emitChange()
      return publicUser(user)
    },

    listMyOrders: async function () {
      await initFirebase()
      var user = currentUserRecord()
      if (!user) fail('Please sign in first.')
      return cache.orders
        .filter(function (o) { return o.customer === user.id })
        .sort(byNewest)
        .slice(0, 25)
    },

    placeOrder: async function (body) {
      await initFirebase()
      var user = currentUserRecord()
      if (!user) fail('Sign in before placing your order.')
      if (ORDER_TYPES.indexOf(body.orderType) < 0) fail('Choose a valid order type.')
      var order = await createOrderInDb({ customer: user.id, items: body.items, orderType: body.orderType })
      return { id: order.id, status: order.status, total: order.total }
    },

    currentStaff: function () {
      return getSession(STAFF_SESSION_KEY) ? { name: STAFF_ACCOUNT.name, username: STAFF_ACCOUNT.username } : null
    },

    staffLogin: async function (username, password) {
      username = (username || '').trim().toLowerCase()
      if (username !== STAFF_ACCOUNT.username || password.length < 8 || password.length > 128)
        fail('Username atau kata laluan tidak betul.')
      if (password !== STAFF_ACCOUNT.password) fail('Username atau kata laluan tidak betul.')
      setSession(STAFF_SESSION_KEY, true, STAFF_SESSION_MS)
      return { name: STAFF_ACCOUNT.name, username: STAFF_ACCOUNT.username }
    },

    staffLogout: async function () {
      localStorage.removeItem(STAFF_SESSION_KEY)
    },

    staffDashboard: async function () {
      if (!getSession(STAFF_SESSION_KEY)) return null
      await initFirebase()
      var userById = {}
      cache.users.forEach(function (u) { userById[u.id] = u })
      var byName = function (a, b) { return (a.name || '').localeCompare(b.name || '') }
      return {
        staff: { name: STAFF_ACCOUNT.name, username: STAFF_ACCOUNT.username },
        customerCount: cache.users.length,
        customers: cache.users
          .slice()
          .sort(byName)
          .slice(0, 100)
          .map(function (c) {
            return { id: c.id, name: c.name, email: c.email, points: c.points || 0, stamps: c.stamps || 0 }
          }),
        menu: cache.menu
          .slice()
          .sort(byName)
          .slice(0, 100)
          .map(function (m) {
            return {
              id: m.id,
              name: m.name,
              description: m.description,
              category: m.category,
              price: Number(m.price),
              imageStyle: m.imageStyle || 'americano',
              active: !!m.active,
            }
          }),
        orders: cache.orders
          .slice()
          .sort(byNewest)
          .slice(0, 30)
          .map(function (o) {
            var c = o.customer ? userById[o.customer] : null
            return {
              id: o.id,
              customer: (c && (c.name || c.email)) || o.walkInCustomerName || 'Walk-in customer',
              orderType: o.orderType,
              status: o.status,
              paymentStatus: o.paymentStatus,
              total: Number(o.total),
              createdAt: o.createdAt,
              items: (o.items || []).map(function (i) {
                return { name: i.productName, quantity: i.quantity }
              }),
            }
          }),
      }
    },

    staffCreateOrder: async function (body) {
      requireStaff()
      var customer = typeof body.customer === 'string' ? body.customer : ''
      var walkIn = typeof body.walkInCustomerName === 'string' ? body.walkInCustomerName.trim() : ''
      if (!customer && (!walkIn || walkIn.length > 80)) fail('Choose a customer or enter a valid walk-in name.')
      if (ORDER_TYPES.indexOf(body.orderType) < 0) fail('Choose pickup or dine-in.')
      var notes = typeof body.notes === 'string' ? body.notes.trim() : ''
      if (notes.length > 300) fail('Notes are too long.')
      var rawItems = Array.isArray(body.items) ? body.items : []
      if (rawItems.length < 1 || rawItems.length > 20) fail('Choose between 1 and 20 drinks.')
      var order = await createOrderInDb({
        customer: customer || null,
        walkInCustomerName: customer ? undefined : walkIn,
        items: rawItems,
        orderType: body.orderType,
        notes: notes,
      })
      return { id: order.id, status: order.status, total: order.total }
    },

    staffUpdateOrder: async function (body) {
      requireStaff()
      await initFirebase()
      var allowed = ['received', 'preparing', 'ready', 'cancelled']
      var status = allowed.indexOf(body.status) >= 0 ? body.status : undefined
      var paymentStatus = body.paymentStatus === 'paid' ? 'paid' : undefined
      if (!body.id || (!status && !paymentStatus)) fail('Invalid order update.')
      var order = cache.orders.find(function (o) { return o.id === body.id })
      if (!order) fail('Invalid order update.')
      var nextPayment = paymentStatus || order.paymentStatus
      var nextStatus = status || order.status
      if (nextPayment === 'paid') {
        nextStatus = 'completed'
      } else if (nextStatus === 'completed') {
        fail('An order must be marked as paid before it can be completed.')
      }
      var updatedAt = now()
      await fb.fs.updateDoc(fb.fs.doc(fb.db, 'orders', order.id), {
        status: nextStatus,
        paymentStatus: nextPayment,
        updatedAt: updatedAt,
      })
      return { id: order.id, status: nextStatus, paymentStatus: nextPayment }
    },

    staffToggleMenu: async function (id, active) {
      requireStaff()
      await initFirebase()
      if (!id || typeof active !== 'boolean') fail('Invalid staff action.')
      await fb.fs.updateDoc(fb.fs.doc(fb.db, 'menu', id), { active: active })
    },

    staffSaveMenu: async function (body, id) {
      requireStaff()
      await initFirebase()
      var data = validateMenu(body)
      if (id) {
        await fb.fs.updateDoc(fb.fs.doc(fb.db, 'menu', id), data)
      } else {
        var newId = uid()
        await fb.fs.setDoc(fb.fs.doc(fb.db, 'menu', newId), Object.assign({ createdAt: now() }, data))
      }
    },

    staffDeleteMenu: async function (id) {
      requireStaff()
      await initFirebase()
      if (!id) fail('Menu item is required.')
      await fb.fs.deleteDoc(fb.fs.doc(fb.db, 'menu', id))
    },

    resetAll: function () {
      localStorage.removeItem(USER_SESSION_KEY)
      localStorage.removeItem(STAFF_SESSION_KEY)
      emitChange()
    },
  }

  window.Osoi = Osoi
})()