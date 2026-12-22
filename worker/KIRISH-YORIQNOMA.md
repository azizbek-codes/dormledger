# Haqiqiy tizimni ochish: birinchi superadmin va kirish serveri

Hali hech biri bajarilmagan. Qoidalar Firestore emulyatorida sinalgan; avval `fire.js` yangi tuzilishga o‘tishi shart. Parol, kalit va kodlarni chatga yozmang.

## A. Siz bajarasiz (Firebase Console)
1. **Authentication → Users → Add user**: o‘z emailingiz va vaqtinchalik parol. Chiqqan **UID** ni nusxalang.
2. Shu foydalanuvchi qatorida **⋮ → Reset password**. Xatdagi havola orqali o‘z parolingizni qo‘ying: email shu bilan tasdiqlanadi.
3. **Firestore → `setup` → hujjat `owner`**: `uid` (matn, 1-qadamdagi), `email` (matn, kichik harf), `expiresAt` (timestamp, ertangi kun), `used` (boolean, `false`).
4. Saytga kirib, «Superadmin hisobini faollashtirish»ni bosing. U bir marta ishlaydi. Boshqa UID, tasdiqlanmagan email, o‘tgan muddat yoki faol superadmin bo‘lsa, server rad etadi.

Ro‘yxatdan birinchi o‘tgan odam avtomatik superadmin bo‘lmaydi.

## B. Server (Cloudflare Worker, `worker/kirish.js`; `public/js/data/access.js` bilan birga yig‘iladi)
| O‘zgaruvchi | Turi | Qiymat |
|---|---|---|
| `PROJECT_ID` | oddiy | Firebase loyiha IDsi |
| `SITE_URL` | oddiy | Sayt manzili, oxirida `/` |
| `ALLOWED_ORIGINS` | oddiy | Sayt manzili, `/` siz |
| `TTJS`, `FACULTIES` | oddiy | `1,2,…,9` va `A\|B\|C` |
| `SERVICE_ACCOUNT` | **Secret** | Xizmat akkaunti JSON (Console → Project settings → Service accounts) |
| `MAIL_URL`, `MAIL_FROM` | oddiy | Pochta xizmati manzili va jo‘natuvchi |
| `MAIL_KEY` | **Secret** | Pochta xizmati kaliti |

`EMULATOR` o‘zgaruvchisini ishlab turgan serverga **hech qachon qo‘ymang**: u token imzosini tekshirmaydi. Tayyor bo‘lgach, manzil `public/js/config.js` dagi `STAFF_API` ga yoziladi.

Pochta xizmati kerak, chunki Firebase’ning o‘z xatida bizning 7 kunlik, bir martalik havolamiz bo‘lmaydi. Xizmatni tanlash, hisob ochish va kalit olish sizdan. Parolni tiklash xati Firebase’ning o‘zidan ketadi.

## C. Eski mudir kodi
Yo‘li kod va lokal qoidalardan olib tashlandi, yangi tizimda ishlamaydi. Lekin eski qoidalar internetdagi bazaga yuklangan-yuklanmagani tasdiqlanmagan. Shuning uchun koddan boshqa foydalanmang; `MAXFIY-MUDIR-KODI.txt` va eski zaxiradagi nusxasini yangi qoidalar yuklangach o‘zingiz o‘chiring.
