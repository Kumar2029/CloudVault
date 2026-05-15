# ☁️ CloudVault - Online File Management System

A production-ready file management system with upload, folders, sharing, favorites, trash, and activity tracking.

## Quick Start (Docker — Recommended)

**Prerequisites:** Install [Docker Desktop](https://www.docker.com/products/docker-desktop/) on your machine.

```bash
cd "D:\Online File Management System"
docker-compose up --build
```

That's it! Open **http://localhost:5000** in your browser.

- Create an account and start uploading files
- PostgreSQL database is automatically set up
- Files persist in Docker volumes

To stop: `Ctrl+C` or `docker-compose down`

---

## Manual Setup (Development)

### Prerequisites
- Node.js 18+ (https://nodejs.org)
- PostgreSQL 14+ (https://www.postgresql.org/download/)

### 1. Set up the database
Create a PostgreSQL database called `cloudvault`, then update the connection string in `server/.env`.

### 2. Start the backend
```bash
cd server
npm install
npx prisma migrate deploy
npx prisma generate
npm run dev
```

### 3. Start the frontend
```bash
cd client
npm install
npm start
```

Open **http://localhost:3000** — the frontend proxies API calls to the backend on port 5000.

---

## Environment Variables

Copy `server/.env` and update for production:

| Variable | Description | Default |
|----------|-------------|---------|
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://cloudvault:cloudvault123@localhost:5432/cloudvault` |
| `JWT_SECRET` | Secret key for JWT tokens (change this!) | `your-super-secret-jwt-key-change-in-production` |
| `PORT` | Server port | `5000` |
| `CLIENT_URL` | Frontend URL (for CORS) | `http://localhost:3000` |
| `UPLOAD_DIR` | File storage directory | `./uploads` |
| `NODE_ENV` | Environment | `development` |

---

## Features

- ✅ User signup/login with JWT authentication
- ✅ Drag-and-drop file upload (up to 5GB)
- ✅ Nested folder organization
- ✅ File search by name
- ✅ Favorites (star files)
- ✅ Trash with restore/permanent delete
- ✅ Shareable links (public download)
- ✅ Password-protected shares
- ✅ Expiring share links
- ✅ Activity log
- ✅ Storage usage tracking (5GB per user)
- ✅ Bulk download as ZIP
- ✅ Rate limiting & security headers
- ✅ Responsive dark-themed UI

## Project Structure

```
├── client/                 # React frontend
│   ├── src/
│   │   ├── pages/         # Login, Signup, Dashboard, SharedFile
│   │   ├── context/       # Auth context
│   │   ├── api.js         # Axios instance
│   │   └── App.js         # Router
│   └── package.json
├── server/                 # Express backend
│   ├── src/
│   │   ├── routes/        # auth, files, folders, shares, user
│   │   ├── middleware/    # JWT auth
│   │   └── index.js       # Server entry
│   ├── prisma/            # Database schema & migrations
│   └── package.json
├── Dockerfile             # Multi-stage production build
├── docker-compose.yml     # Full stack deployment
└── PRD-Online-File-Management-System.md
```

## Production Deployment

1. Change `JWT_SECRET` in `docker-compose.yml` to a strong random string
2. Change the PostgreSQL password
3. Run `docker-compose up --build -d`
4. (Optional) Put behind nginx/Caddy for HTTPS

---

Built with ❤️ using React, Express, PostgreSQL, and Prisma.
