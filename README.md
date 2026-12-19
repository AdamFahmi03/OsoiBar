# Osoi Bar — versi HTML + CSS + JavaScript

Tiada build, tiada npm. Interface sama dengan versi Next.js (CSS asal dipakai terus).

## Cara run (VS Code)
1. Buka folder ni dalam VS Code.
2. Pasang extension **Live Server**, klik kanan `index.html` → **Open with Live Server**.
   (Boleh juga double-click `index.html`, tapi Live Server lebih stabil.)

## Laman
| Fail | Fungsi |
|---|---|
| `index.html` | App pelanggan: Home, Menu, Cart, Rewards, Account |
| `staff-login.html` → `staff.html` | Portal staf: queue, bayaran, menu, customers, walk-in order |

## Login staf
- ID: `osoibar`
- Password: `osoibar123`
Tukar di bahagian atas `js/store.js` (`STAFF_ACCOUNT`).

## Macam mana data disimpan
Tiada server. Semua data (menu, akaun pelanggan, order) disimpan dalam **localStorage browser**
melalui `js/store.js`, yang meniru peraturan backend asal:
- harga disnapshot masa order, max 20 item, max 20 qty setiap item
- 1 point setiap RM1, 1 stamp setiap minuman (customer berdaftar sahaja)
- order hanya jadi "completed" selepas staf sahkan bayaran
- item menu yang dimatikan tak boleh dipesan
- buka tab pelanggan dan tab staf serentak (browser sama): order baru muncul terus

Had: data hanya wujud dalam satu browser/peranti. Pelanggan di telefon dan staf di komputer lain
TAK akan nampak data masing-masing. Untuk guna sebenar, perlukan backend (versi Next.js + Payload).
Kata laluan pelanggan di-hash tapi ini tetap demo, bukan keselamatan sebenar.

Reset semua data: DevTools → Console → `Osoi.resetAll(); location.reload()`

## Nota
- Menu asal tiada dalam zip Figma, jadi 8 minuman contoh di-seed. Edit di Staff Portal → Menu.
- `assets/osoi-drinks.png` ialah artwork ganti (sprite 2×2: americano, latte / matcha, chocolate)
  sebab fail asal rosak (pointer Git LFS). Kalau ada gambar asal, letak di path yang sama
  (kekalkan susunan 2×2).
- Ikon (Lucide 0.468, versi sama dengan projek asal) dan font Google dimuat dari internet.
