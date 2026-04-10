# Cosmetics CRM

CRM system for cosmetics sales built with Node.js, Express, Sequelize, and MariaDB.

## What is included
- JWT login for administrator and managers
- Full CRUD for users, clients, products, categories, payment methods, delivery methods, reminders, and orders
- Order statuses: `ACCEPTED`, `ASSEMBLED`, `IN_TRANSIT`, `DELIVERED`, `PAID`, `RETURNED`
- Automatic order number format `MM-XXX`
- Client discounts and product discounts in order totals
- Automatic client history, order counters, blacklist updates, and reminders after closing orders
- Daily and monthly analytics, including payment-method statistics and expected receipts
- Browser dashboard at [http://127.0.0.1:3000](http://127.0.0.1:3000)

## Option 1. Simple Windows setup
This is the easiest option for another Windows user.

### Install first
- Node.js: [https://nodejs.org/](https://nodejs.org/)
- MariaDB Server: [https://mariadb.org/download/](https://mariadb.org/download/)

### Then do this
1. Open the project folder.
2. Run `setup.bat` once.
3. Open `.env` and set the correct MariaDB password if needed.
4. Create a MariaDB database named `cosmetics_crm`.
5. Run `start.bat`.

After startup, open:
- Dashboard: [http://127.0.0.1:3000](http://127.0.0.1:3000)
- API: [http://127.0.0.1:3000/api](http://127.0.0.1:3000/api)

Default admin login:
- login: `admin`
- password: `admin123`

## Option 2. Manual local setup
1. Copy `.env.example` to `.env`.
2. Fill in the correct database credentials.
3. Create the MariaDB database:
   ```sql
   CREATE DATABASE cosmetics_crm;
   ```
4. Install dependencies:
   ```bash
   npm install
   ```
5. Sync the database schema and defaults:
   ```bash
   npm run db:sync
   ```
6. Start the server:
   ```bash
   npm run start
   ```

## Option 3. Docker Compose
This option is convenient when you want to run everything without installing MariaDB manually.

### Requirements
- Docker Desktop

### Start
```bash
docker compose up --build
```

This starts:
- MariaDB on `127.0.0.1:3306`
- CRM app on [http://127.0.0.1:3000](http://127.0.0.1:3000)

Docker uses these built-in credentials:
- DB name: `cosmetics_crm`
- DB user: `crm_user`
- DB password: `crm_password`
- Admin login: `admin`
- Admin password: `admin123`

### Stop
```bash
docker compose down
```

### Stop and remove database volume
```bash
docker compose down -v
```

## Environment variables
Example values are already in [.env.example](/D:/Codex/CRM-main/.env.example).

Main variables:
- `PORT`
- `DB_HOST`
- `DB_PORT`
- `DB_NAME`
- `DB_USER`
- `DB_PASSWORD`
- `JWT_SECRET`
- `ADMIN_LOGIN`
- `ADMIN_PASSWORD`
- `DB_SYNC_ON_START`

## Main API endpoints
- `POST /api/auth/login`
- `GET/POST/PUT/DELETE /api/users`
- `GET/POST/PUT/DELETE /api/clients`
- `GET/POST/PUT/DELETE /api/products`
- `GET/POST/PUT/DELETE /api/categories`
- `GET/POST/PUT/DELETE /api/payment-methods`
- `GET/POST/PUT/DELETE /api/delivery-methods`
- `GET/POST/PUT/DELETE /api/orders`
- `PATCH /api/orders/:id/status`
- `GET/POST/PUT/DELETE /api/reminders`
- `GET /api/reminders/:id`
- `GET /api/analytics/monthly`
- `GET /api/analytics/daily`
- `GET /api/analytics/monthly-payments`

## Notes
- For local production-like use, keep `DB_SYNC_ON_START=false` and run `npm run db:sync` manually.
- On first successful startup, the project creates the default admin and default payment/delivery methods automatically.
