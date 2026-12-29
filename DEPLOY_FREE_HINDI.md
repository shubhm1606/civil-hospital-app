# FREE Live Deployment Guide (Hindi)

यह प्रोजेक्ट **Vercel (Frontend)** + **Render (Backend)** + **TiDB Cloud / Aiven (Free MySQL)** पर बिल्कुल फ्री में लाइव किया जा सकता है।

## तैयार फाइलें
- `vercel.json` — Vercel root ऑटो-कॉन्फ़िगरेशन (Build Command, `client/dist` और React Router SPA रीफ़्रेश फिक्स)
- `client/vercel.json` — अगर Vercel पर Root Directory `client` रखें तो SPA रीफ़्रेश फिक्स
- `render.yaml` — Render Free Web Service ऑटो-कॉन्फ़िगरेशन (`DB_SSL=true`, `COOKIE_SAME_SITE=none`)
- `Dockerfile` + `.dockerignore` — अगर बाद में Docker/VPS (Chromium हिंदी PDF सहित) पर चलाना हो

---

## Step 1: GitHub पर अपलोड करें
```bat
cd /d C:\xampp\htdocs\hospital_webapp_node_react
git init
git add .
git commit -m "Hospital app ready for free deploy"
git branch -M main
git remote add origin https://github.com/<USERNAME>/<REPO_NAME>.git
git push -u origin main
```

## Step 2: Free Cloud MySQL बनाएँ (TiDB Cloud Serverless / Aiven)
1. **TiDB Cloud Serverless** (फ्री, बिना कार्ड) या **Aiven Free MySQL** पर एक नया डेटाबेस बनाएँ।
2. वहाँ से ये डिटेल्स कॉपी करें: `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`।
3. लोकल XAMPP डेटा import करना हो तो बैकअप लें:
   ```bat
   mysqldump -u root -p your_db_name > backup.sql
   ```
   और Cloud MySQL में import करें (नए खाली DB पर Backend खुद `runMigrations()` चला देगा)।

## Step 3: Backend (Render.com Free)
1. **render.com** पर लॉगिन करें → **New → Blueprint** (या **Web Service**) → अपनी GitHub repo चुनें।
2. `render.yaml` खुद सारी सेटिंग्स उठा लेगा। ये Environment Variables भरें:
   - `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`
   - `DB_SSL=true` (TiDB Cloud/Aiven के लिए पहले से सेट है)
   - `CORS_ORIGIN` और `APP_BASE_URL` (Step 4 के बाद अपना Vercel URL डालें, जैसे `https://my-hospital.vercel.app`)
3. Deploy पूरा होने पर Render का URL कॉपी करें (जैसे `https://civil-hospital-api.onrender.com`)।

## Step 4: Frontend (Vercel.com Free)
1. **vercel.com** पर लॉगिन करें → **Add New → Project** → वही GitHub repo चुनें।
2. सेटिंग्स:
   - **Root Directory**: (खाली / repo root रखें)
   - **Build Command**: `npm run build --workspace=shared && npm run build --workspace=client`
   - **Output Directory**: `client/dist`
   - **Environment Variable**:
     ```env
     VITE_API_BASE_URL=https://civil-hospital-api.onrender.com/api
     ```
3. **Deploy** पर क्लिक करें!
4. Deploy के बाद जो Vercel URL मिले, उसे Render में **`CORS_ORIGIN`** और **`APP_BASE_URL`** में डालकर Render को **Manual Deploy** कर दें।

## Step 5: First Admin Login
Render Shell (या लोकल से Cloud DB पर) seed चलाएँ:
```bash
npm run db:seed
```
उसके बाद अपने Vercel URL पर लॉगिन करें, और **Settings → Email (SMTP) Settings** टैब में जाकर Gmail App Password सेट कर दें!

> **जरूरी नोट**:
> - Free Render सर्विस 15 मिनट खाली रहने पर सो जाती है, अगली बार खुलने में ~30–50 सेकंड लगते हैं।
> - Same-tab **ब्राउज़र प्रिंट** बिना किसी एक्स्ट्रा सेटअप के तुरंत चलता है।
> - Cross-origin (`Vercel → Render`) के लिए `csrfToken` अब JSON बॉडी में भी भेजा जाता है, इसलिए सभी POST/PUT/DELETE कॉल्स सुरक्षित रूप से काम करती हैं।
