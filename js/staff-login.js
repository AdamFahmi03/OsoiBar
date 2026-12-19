/* Osoi Bar — log masuk staf */
;(function () {
  'use strict'

  if (window.lucide) window.lucide.createIcons()

  var form = document.getElementById('login-form')
  var errorBox = document.getElementById('login-error')
  var button = document.getElementById('login-button')
  var label = document.getElementById('login-label')
  var arrow = document.getElementById('login-arrow')

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  }

  form.addEventListener('submit', async function (event) {
    event.preventDefault()
    button.disabled = true
    label.textContent = 'Logging in…'
    if (arrow) arrow.style.display = 'none'
    errorBox.innerHTML = ''

    var data = new FormData(form)
    var username = String(data.get('username') || '').trim().toLowerCase()
    try {
      await Osoi.staffLogin(username, String(data.get('password') || ''))
      window.location.assign('staff.html')
    } catch (e) {
      errorBox.innerHTML =
        '<p class="staff-login-error" role="alert">' +
        esc(e instanceof Error ? e.message : 'Tidak dapat log masuk ke Admin.') +
        '</p>'
      button.disabled = false
      label.textContent = 'Log in to Admin'
      if (arrow) arrow.style.display = ''
    }
  })
})()
