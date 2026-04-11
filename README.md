# CRM для продажи косметики

Серверная CRM-система для работы с клиентами, товарами, заказами, напоминаниями и аналитикой.

Технологии:
- Node.js
- Express
- Sequelize
- MariaDB

## Что умеет проект
- авторизация по JWT для администратора и менеджеров
- CRUD для пользователей, клиентов, товаров, категорий, способов оплаты, способов доставки, напоминаний и заказов
- статусы заказа: `ACCEPTED`, `ASSEMBLED`, `IN_TRANSIT`, `DELIVERED`, `PAID`, `RETURNED`
- автоматическая генерация номера заказа в формате `MM-XXX`
- расчёт суммы заказа с учётом скидки клиента и скидки товара
- автоматическое обновление истории заказов клиента, счётчика заказов, blacklist и напоминаний после закрытия заказа
- дневная и месячная аналитика, включая статистику по способам оплаты и ожидаемые поступления
- браузерная панель управления на [http://127.0.0.1:3000](http://127.0.0.1:3000)

## Быстрый запуск на Windows
Это самый простой вариант для локальной работы.

### Что нужно установить
- Node.js: [https://nodejs.org/](https://nodejs.org/)
- MariaDB Server: [https://mariadb.org/download/](https://mariadb.org/download/)

### Запуск
1. Открой папку проекта.
2. Один раз запусти `setup.bat`.
3. Проверь файл `.env` и укажи правильный пароль от MariaDB, если нужно.
4. Создай базу данных `cosmetics_crm`.
5. Запусти:
   - `start.bat`, если MariaDB у тебя уже работает как служба
   - `start-with-db.bat`, если MariaDB нужно поднимать вручную

После запуска открой:
- панель: [http://127.0.0.1:3000](http://127.0.0.1:3000)
- API: [http://127.0.0.1:3000/api](http://127.0.0.1:3000/api)

Данные администратора по умолчанию:
- логин: `admin`
- пароль: `admin123`

## Ручной локальный запуск
1. Скопируй `.env.example` в `.env`.
2. Укажи правильные параметры подключения к базе.
3. Создай базу данных:
   ```sql
   CREATE DATABASE cosmetics_crm;
   ```
4. Установи зависимости:
   ```bash
   npm install
   ```
5. Синхронизируй структуру базы и базовые данные:
   ```bash
   npm run db:sync
   ```
6. Запусти сервер:
   ```bash
   npm run start
   ```

## Docker Compose
Этот вариант удобен, если ты хочешь запускать проект через контейнеры.

### Что нужно
- Docker Desktop

### Запуск
```bash
docker compose up --build
```

После запуска будут доступны:
- приложение: [http://127.0.0.1:3000](http://127.0.0.1:3000)
- база MariaDB: `127.0.0.1:3306`

Параметры по умолчанию для Docker:
- база: `cosmetics_crm`
- пользователь БД: `crm_user`
- пароль БД: `crm_password`
- логин администратора: `admin`
- пароль администратора: `admin123`

### Остановка
```bash
docker compose down
```

### Остановка с удалением тома базы
```bash
docker compose down -v
```

## Файл .env
Шаблон находится в [.env.example](/D:/Codex/CRM-main/.env.example).

Основные переменные:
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

## Основные API endpoint'ы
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

## Дополнительные bat-файлы
- `setup.bat` — подготовка проекта к запуску
- `start.bat` — запуск CRM, если MariaDB уже работает
- `start-with-db.bat` — запуск MariaDB и CRM одной кнопкой
- `open-cloudflare-tunnel.bat` — быстрый публичный туннель для показа заказчику

## Важные замечания
- Для более безопасного локального использования держи `DB_SYNC_ON_START=false` и запускай `npm run db:sync` отдельно.
- При первом успешном запуске проект автоматически создаёт администратора и базовые способы оплаты и доставки.
- Для постоянной работы в интернете лучше использовать VPS, домен, Nginx и HTTPS.
