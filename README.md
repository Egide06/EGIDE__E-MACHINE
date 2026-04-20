## eMachineCheck (prototype web app)

This is a **zero-build** web app (plain HTML/CSS/JS) inspired by your prototype screenshots:

- Landing page
- Home (Check Status / Register)
- Register New Machine (Student / Visitor)
- Check Machine Status (by serial number)
- Demo Login

Data is stored in the browser using **LocalStorage**, so it works immediately without a backend.

### Run locally

Any static server works. If you have Python installed:

```bash
python -m http.server 5173
```

Then open `http://localhost:5173` in your browser.

If you don’t have Python, you can use the included PowerShell server:

```powershell
.\server.ps1 -Port 5173
```

If you don’t want a server, you can usually open `index.html` directly, but some browsers restrict storage on `file://` URLs, so a small server is recommended.

### Default demo login

- Email: `admin@emachinecheck.local`
- Password: `admin123`

You can also create your own account from **Sign up**.

### Deploy (GitHub Pages)

1. Create a GitHub repo and push this folder (or push the whole project repo).
2. In GitHub: **Settings → Pages**
3. Source: **Deploy from a branch**
4. Branch: `main` and folder `/ (root)`
5. Save, then wait for GitHub to publish.

### Deploy (Netlify)

1. Drag-and-drop this folder into Netlify’s “Deploy” page, or connect your Git repository.
2. Build command: **none**
3. Publish directory: **.**

### Notes / Next upgrade path

This is a UI + client storage prototype. If you want “production” features (real users, database, admin roles, audit logs),
the next step is to add a backend (Node/Express or Next.js) + a real database (Postgres/Supabase).

