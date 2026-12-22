# Mudir yordamchisiga AI ni ulash (bepul, karta kerak emas)

AI ulanmasa ham yordamchi **oddiy rejimda** ishlaydi. AI ulansa, erkin gapni tushunadi.
AI ning bepul kunlik limiti tugasa, sayt o‘zi oddiy rejimga o‘tadi va limit yangilanganda (Los-Anjeles vaqti bilan yarim tunda, Toshkentda taxminan ertalab 12:00–13:00) AI ga qaytadi.

Kalitni hech kimga, chatga ham yubormang. U faqat Cloudflare ichida turadi.

## 1. Gemini kaliti (Google AI Studio)
1. https://aistudio.google.com ga Google hisobingiz bilan kiring.
2. **Get API key → Create API key**. Kalitni nusxa oling, hozircha hech qayerga yozmang.
3. Bepul tarifda karta so‘ralmaydi. Agar karta yoki «billing» so‘rasa — to‘xtang va menga ayting.

## 2. Cloudflare Worker (bepul server)
1. https://dash.cloudflare.com da ro‘yxatdan o‘ting (email + parol).
2. **Workers & Pages → Create → Worker** (Hello World) → nomi masalan `sd-ai` → **Deploy**.
3. **Edit code** → ichidagini o‘chirib, `worker/ai-agent.js` faylining hammasini qo‘ying → **Deploy**.
4. Worker → **Settings → Variables and Secrets**:
   - `GEMINI_KEY` — turi **Secret**, qiymati 1-qadamdagi kalit;
   - `PROJECT_ID` — `smart-dormitory-uz`;
   - `ALLOWED_ORIGINS` — `https://smart-dormitory-uz.web.app,https://smart-dormitory-uz.firebaseapp.com`;
   - `MODEL` — bo‘sh qoldiring (yoki AI Studio’dagi bepul model nomi).
5. Worker manzilini nusxa oling: `https://sd-ai.<sizning-nomingiz>.workers.dev`.

## 3. Saytga ulash
Saytda mudir bo‘lib kiring → **Yordamchi** → pastdagi **AI ni ulash** → manzilni qo‘ying → **Saqlash**.
Yuqorida «AI ulangan» chiqadi. Sinab ko‘ring: «305-xonaga Ali Valiyevni qo‘sh».

## Xavfsizlik
- Worker faqat saytingizdan kelgan va **mudir** hisobi bilan kirgan so‘rovga javob beradi (Firebase token tekshiriladi).
- AI hech narsani o‘zi o‘zgartirmaydi: nima qilishini ko‘rsatadi, siz tasdiqlaysiz. Bajarishni sayt sizning huquqingiz bilan qiladi.
- Platformani yopish, texnik xizmat, parol va mudir huquqi AI ga yopiq.

## Limitlar (o‘zingiz tekshiring)
Bepul limit raqamlarini men rasmiy sahifadan tekshirmadim, ular o‘zgarib turadi:
- Gemini: https://ai.google.dev/gemini-api/docs/rate-limits
- Cloudflare Workers: https://developers.cloudflare.com/workers/platform/pricing/
Bitta yotoqxona mudiri kuniga bir necha o‘nlab buyruq yozadi — bu odatda bepul limitdan ancha kam.
