# College Mobile Data Setup Guide (Zero Laptop Needed!)

Your game now builds as a **single unified HTTPS/WSS cloud server** that serves:
1. Real-time Socket.io multiplayer server (`/socket.io`, `/health`, `/api/roles`)
2. Full 3D web game (`client/dist`) so iPhone/Android friends can even scan the QR code and play straight in their browser!

---

## Option A (Recommended): Free 24/7 Cloud Hosting on Render (No Laptop Required!)

1. **Push this project to a GitHub repo** (private or public):
   - `.env` and `client/android/app/build/` are already gitignored.
   ```powershell
   git init
   git add .
   git commit -m "Ready for college mobile data multiplayer"
   git remote add origin https://github.com/<YOUR_USER>/<YOUR_REPO>.git
   git branch -M main
   git push -u origin main
   ```

2. **Deploy free on Render.com (no credit card required):**
   - Sign in at https://render.com with GitHub.
   - Click **New + → Blueprint** (or **Web Service** → choose your repo).
   - `render.yaml` + `Dockerfile` are auto-detected (`plan: free`, `healthCheckPath: /health`).
   - Click **Apply / Create Web Service** and wait ~3 minutes.
   - Copy your live URL, e.g. `https://raja-rani-thirudan-police-3d.onrender.com`.

3. **Bake the URL into the shareable Android APK:**
   - Update `client/.env`:
     ```env
     VITE_SERVER_URL=https://YOUR-RENDER-URL.onrender.com
     ```
   - Rebuild APK:
     ```powershell
     npm.cmd run build --workspace=client
     cd client; npx.cmd cap sync android
     cd android; .\gradlew.bat assembleDebug
     ```
   - Share `client\android\app\build\outputs\apk\debug\app-debug.apk` on WhatsApp with all your friends!
   - **Tip:** Render free tier sleeps after 15 min idle (~30s wake-up on the first open). Open the app once before starting the match and it stays awake smoothly throughout your game!
   - **Bonus:** Any friend who doesn't install the APK (or uses iPhone) can simply scan the Lobby **QR code** and play in their browser on mobile data!

---

## Option B: Instant Mobile Data Test (Using Your PC + Cloudflare Tunnel)

If you want to test on mobile data immediately without creating a Render account:
```powershell
cloudflared tunnel --url http://localhost:3001
```
Paste the generated `https://xxxx.trycloudflare.com` URL inside the app (**Online/Offline pill → Server Connection → Save & Reload**). Note: this only stays live while your PC stays turned on and awake.
