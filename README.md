# مسارك ستوديو (Masarak Studio)

تطبيق ويب عربي متكامل لتحويل ملفات **Google Maps Timeline (`.json`)** وملفات **`.gpx`** إلى فيديوهات خرائط متحركة بأسلوب **TravelBoast** مع لوحة إحصائيات ذكية لأكثر المناطق زيارة — بخصوصية 100% (كل المعالجة تتم محلياً داخل المتصفح ولا يُرفع ملفك لأي خادم).

## طريقة النشر كموقع مباشر على الإنترنت (مجاناً)

### عبر Cloudflare Pages (موصى به)
1. ارفع محتويات هذا المجلد إلى مستودع جديد على **GitHub**.
2. افتح **Cloudflare Dashboard** ← **Workers & Pages** ← **Create** ← **Pages** ← **Connect to Git**.
3. اختر المستودع واضبط الإعدادات التالية:
   - **Framework preset:** `Vite`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. اضغط **Save and Deploy** وخلال دقيقة سيصبح موقعك شغالاً على رابط مباشر يعمل من الجوال والكمبيوتر.

### التشغيل محلياً على جهازك
```bash
npm install
npm run dev
```
