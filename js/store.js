/* ============================================================
   Osoi Bar — Backend Firebase Auth + Firestore (Real-time)
   Multi-login: Email atau Nombor Telefon + Password
   ============================================================ */
(function () {
  'use strict'

  // ---- Tetapan --------------------------------------------------------
  var STAFF_UID = '48rEpE2yOscUZBdRwwxdQAd3QK53'
  var STAFF_DEFAULT_EMAIL = 'osoibar@gmail.com' // tukar jika email staf lain
  var STAFF_NAME = 'Osoi Bar Staff'
  // ---------------------------------------------------------------------

  var CATEGORIES = ['Espresso', 'Matcha', 'Chocolate', 'Tea', 'Seasonal']
  var IMAGE_STYLES = ['americano', 'latte', 'matcha', 'chocolate']
  var ORDER_TYPES = ['pickup', 'dine-in']

  var FIREBASE_CONFIG = {
    apiKey: 'AIzaSyA-8LjgUlnGJ8x82jILeAxIr-AcASxI9cY',
    authDomain: 'osoi-bar-app.firebaseapp.com',
    projectId: 'osoi-bar-app',
    storageBucket: 'osoi-bar-app.firebasestorage.app',
    messagingSenderId: '864105916232',
    appId: '1:864105916232:web:04e728ea817628107eb57d',
    measurementId: 'G-MM75NQDFGQ',
  }

  var cache = { menu: [], users: [], orders: [], me: null }
  var listeners = []
  var fbReady = null
  var fb = null
  var authUser = null
  var activeUnsubs = []

  function emitChange() {
    listeners.forEach(function (cb) {
      try {
        cb()
      } catch (e) {}
    })
  }

  function clearDataListeners() {
    activeUnsubs.forEach(function (u) {
      try {
        u()
      } catch (e) {}
    })
    activeUnsubs = []
  }

  function normalizePhone(raw) {
    return String(raw || '').replace(/[^\d+]/g, '').replace(/^\+60/, '0')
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

  function isStaffAuth() {
    return !!(authUser && authUser.uid === STAFF_UID)
  }

  function attachRoleListeners() {
    clearDataListeners()
    cache.users = []
    cache.orders = []
    cache.me = null
    if (!authUser || !fb) return

    var db = fb.db
    var fs = fb.fs

    if (isStaffAuth()) {
      // Staf: pantau semua users & semua orders
      activeUnsubs.push(
        fs.onSnapshot(fs.collection(db, 'users'), function (snap) {
          cache.users = snap.docs.map(function (d) {
            return Object.assign({ id: d.id }, d.data())
          })
          emitChange()
        })
      )
      activeUnsubs.push(
        fs.onSnapshot(fs.collection(db, 'orders'), function (snap) {
          cache.orders = snap.docs.map(function (d) {
            return Object.assign({ id: d.id }, d.data())
          })
          emitChange()
        })
      )
    } else {
      // Pelanggan: pantau profil sendiri & order sendiri sahaja
      activeUnsubs.push(
        fs.onSnapshot(fs.doc(db, 'users', authUser.uid), function (snap) {
          cache.me = snap.exists() ? Object.assign({ id: snap.id }, snap.data()) : null
          emitChange()
        })
      )
      var q = fs.query(fs.collection(db, 'orders'), fs.where('customer', '==', authUser.uid))
      activeUnsubs.push(
        fs.onSnapshot(q, function (snap) {
          cache.orders = snap.docs.map(function (d) {
            return Object.assign({ id: d.id }, d.data())
          })
          emitChange()
        })
      )
    }
  }

  function initFirebase() {
    if (fbReady) return fbReady
    fbReady = (async function () {
      var appMod = await import('https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js')
      var fsMod = await import('https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js')
      var authMod = await import('https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js')

      var app = appMod.initializeApp(FIREBASE_CONFIG)
      var db = fsMod.getFirestore(app)
      var auth = authMod.getAuth(app)
      fb = { db: db, fs: fsMod, auth: auth, authMod: authMod }

      // Real-time menu (awam)
      fsMod.onSnapshot(fsMod.collection(db, 'menu'), function (snap) {
        if (snap.empty && isStaffAuth()) {
          seedMenuIfEmpty()
          return
        }
        cache.menu = snap.docs.map(function (d) {
          return Object.assign({ id: d.id }, d.data())
        })
        emitChange()
      })

      // Tunggu status auth awal
      await new Promise(function (resolve) {
        var resolved = false
        authMod.onAuthStateChanged(auth, function (user) {
          authUser = user
          attachRoleListeners()
          emitChange()
          if (!resolved) {
            resolved = true
            resolve()
          }
        })
      })
    })()
    return fbReady
  }

  var seeding = false
  async function seedMenuIfEmpty() {
    if (seeding || !fb || !isStaffAuth()) return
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

  function requireStaff() {
    if (!isStaffAuth()) fail('Staff login required.')
  }

  async function resolveLoginEmail(identifier) {
    var raw = cleanText(identifier, 160)
    if (!raw) fail('Masukkan email atau nombor telefon.')
    if (raw.includes('@')) return raw.toLowerCase()

    var phone = normalizePhone(raw)
    if (phone.length < 8) fail('Nombor telefon tidak sah.')
    var snap = await fb.fs.getDoc(fb.fs.doc(fb.db, 'phoneLookup', phone))
    if (!snap.exists() || !snap.data().email) {
      fail('Nombor telefon belum berdaftar.')
    }
    return snap.data().email
  }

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
      var customer = isStaffAuth()
        ? cache.users.find(function (u) { return u.id === customerId })
        : cache.me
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
    STAFF_USERNAME: STAFF_DEFAULT_EMAIL,

    onChange: function (cb) {
      listeners.push(cb)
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
      if (!authUser || isStaffAuth()) return null
      return publicUser(cache.me)
    },

    signup: async function (body) {
      await initFirebase()
      var email = cleanText(body.email, 160).toLowerCase()
      var password = typeof body.password === 'string' ? body.password : ''
      var name = cleanText(body.name, 80)
      var phone = normalizePhone(cleanText(body.phone, 24))

      if (!email.includes('@') || password.length < 8 || password.length > 128)
        fail('Enter a valid email and a password of at least 8 characters.')
      if (!name) fail('Name is required.')
      if (!phone || phone.length < 8) fail('Enter a valid phone number.')

      // Pastikan nombor telefon belum digunakan akaun lain
      var lookupSnap = await fb.fs.getDoc(fb.fs.doc(fb.db, 'phoneLookup', phone))
      if (lookupSnap.exists()) fail('Nombor telefon ini sudah berdaftar.')

      var cred = await fb.authMod.createUserWithEmailAndPassword(fb.auth, email, password)
      var uidNew = cred.user.uid
      var user = {
        id: uidNew,
        email: email,
        name: name,
        phone: phone,
        points: 0,
        stamps: 0,
        createdAt: now(),
      }

      await fb.fs.setDoc(fb.fs.doc(fb.db, 'users', uidNew), user)
      await fb.fs.setDoc(fb.fs.doc(fb.db, 'phoneLookup', phone), { email: email, uid: uidNew })

      cache.me = user
      emitChange()
      return publicUser(user)
    },

    login: async function (body) {
      await initFirebase()
      // Boleh terima email ATAU nombor telefon dalam medan email/identifier
      var identifier = body.email || body.phone || body.identifier || ''
      var password = typeof body.password === 'string' ? body.password : ''
      if (password.length < 8 || password.length > 128)
        fail('Masukkan kata laluan sekurang-kurangnya 8 aksara.')

      var email = await resolveLoginEmail(identifier)
      var cred = await fb.authMod.signInWithEmailAndPassword(fb.auth, email, password)
      var snap = await fb.fs.getDoc(fb.fs.doc(fb.db, 'users', cred.user.uid))
      cache.me = snap.exists() ? Object.assign({ id: snap.id }, snap.data()) : null
      emitChange()
      return publicUser(cache.me)
    },

    logout: async function () {
      await initFirebase()
      await fb.authMod.signOut(fb.auth)
      cache.me = null
      cache.orders = []
      emitChange()
    },

    resetPassword: async function (identifier) {
      await initFirebase()
      var email = await resolveLoginEmail(identifier)
      await fb.authMod.sendPasswordResetEmail(fb.auth, email)
      return email
    },

    updateAccount: async function (body) {
      await initFirebase()
      if (!authUser || isStaffAuth()) fail('Please sign in first.')
      var name = cleanText(body.name, 80)
      var phone = normalizePhone(cleanText(body.phone, 24))
      if (!name) fail('Name is required.')
      await fb.fs.updateDoc(fb.fs.doc(fb.db, 'users', authUser.uid), { name: name, phone: phone })
      if (phone && phone.length >= 8) {
        await fb.fs.setDoc(fb.fs.doc(fb.db, 'phoneLookup', phone), {
          email: authUser.email,
          uid: authUser.uid,
        })
      }
      if (cache.me) {
        cache.me.name = name
        cache.me.phone = phone
      }
      emitChange()
      return publicUser(cache.me)
    },

    listMyOrders: async function () {
      await initFirebase()
      if (!authUser || isStaffAuth()) fail('Please sign in first.')
      return cache.orders
        .filter(function (o) { return o.customer === authUser.uid })
        .sort(byNewest)
        .slice(0, 25)
    },

    placeOrder: async function (body) {
      await initFirebase()
      if (!authUser || isStaffAuth()) fail('Sign in before placing your order.')
      if (ORDER_TYPES.indexOf(body.orderType) < 0) fail('Choose a valid order type.')
      var order = await createOrderInDb({ customer: authUser.uid, items: body.items, orderType: body.orderType })
      return { id: order.id, status: order.status, total: order.total }
    },

    currentStaff: function () {
      return isStaffAuth() ? { name: STAFF_NAME, username: authUser.email } : null
    },

    staffLogin: async function (username, password) {
      await initFirebase()
      var raw = (username || '').trim().toLowerCase()
      var email = raw.includes('@') ? raw : STAFF_DEFAULT_EMAIL
      if (!password || password.length < 6) fail('Email atau kata laluan tidak betul.')
      var cred = await fb.authMod.signInWithEmailAndPassword(fb.auth, email, password)
      if (cred.user.uid !== STAFF_UID) {
        await fb.authMod.signOut(fb.auth)
        fail('Akaun ini tiada akses staf.')
      }
      return { name: STAFF_NAME, username: cred.user.email }
    },

    staffLogout: async function () {
      await initFirebase()
      await fb.authMod.signOut(fb.auth)
    },

    staffDashboard: async function () {
      await initFirebase()
      if (!isStaffAuth()) return null
      var userById = {}
      cache.users.forEach(function (u) { userById[u.id] = u })
      var byName = function (a, b) { return (a.name || '').localeCompare(b.name || '') }
      return {
        staff: { name: STAFF_NAME, username: authUser.email },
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
      await initFirebase()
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
      await initFirebase()
      requireStaff()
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
      await initFirebase()
      requireStaff()
      if (!id || typeof active !== 'boolean') fail('Invalid staff action.')
      await fb.fs.updateDoc(fb.fs.doc(fb.db, 'menu', id), { active: active })
    },

    staffSaveMenu: async function (body, id) {
      await initFirebase()
      requireStaff()
      var data = validateMenu(body)
      if (id) {
        await fb.fs.updateDoc(fb.fs.doc(fb.db, 'menu', id), data)
      } else {
        var newId = uid()
        await fb.fs.setDoc(fb.fs.doc(fb.db, 'menu', newId), Object.assign({ createdAt: now() }, data))
      }
    },

    staffDeleteMenu: async function (id) {
      await initFirebase()
      requireStaff()
      if (!id) fail('Menu item is required.')
      await fb.fs.deleteDoc(fb.fs.doc(fb.db, 'menu', id))
    },

    resetAll: function () {
      if (fb && authUser) fb.authMod.signOut(fb.auth)
    },
  }

  window.Osoi = Osoi
})()