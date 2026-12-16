# CampusBite – Campus Food Ordering System

A full-stack campus cafeteria ordering application that allows students to browse food items, manage carts, place orders, make online payments, and track order status in real time. Admins can manage menu items, inventory, orders, and analytics.

## 🚀 Live Demo

- **Frontend:** https://campus-bite-six-mu.vercel.app/
- **Backend API:** https://campusbite-ybbg.onrender.com
- **API Health Check:** https://campusbite-ybbg.onrender.com/health
- **Menu API:** https://campusbite-ybbg.onrender.com/api/v1/menu



## 🚀 Features

### Student Features
- User registration and login with JWT authentication.
- Browse cafeteria menu items with images and availability.
- Add, update, and remove cart items.
- Place orders and track order status.
- Online payment integration using Razorpay.
- Real-time order notifications through WebSockets.
- View order history and payment status.

### Admin Features
- Role-based admin access.
- Create, update, and delete menu items.
- Manage inventory and stock quantities.
- View and manage customer orders.
- Update order status.
- Dashboard analytics.
- Low-stock monitoring.

## 🛠️ Tech Stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, Vite 8, JavaScript |
| Backend | Node.js, Express 5 |
| Database | PostgreSQL |
| Caching | Redis |
| Authentication | JWT, bcryptjs |
| Payments | Razorpay |
| Real-time communication | WebSockets |
| API protection | Express Rate Limit, Redis |
| Version Control | Git, GitHub |

## ⭐ Key Technical Implementations

- **Concurrency-safe inventory:** PostgreSQL transactions and `SELECT FOR UPDATE` row locking prevent multiple users from purchasing the same available stock.
- **Idempotent checkout:** Idempotency keys prevent duplicate order creation and repeated inventory deductions when checkout requests are retried.
- **Secure authentication:** JWT-based authentication and role-based authorization for student and admin operations.
- **Real-time notifications:** WebSocket communication delivers order updates and notifications.
- **Redis integration:** Menu caching and Redis-backed API rate limiting.
- **Payment verification:** Razorpay payment creation and signature verification.
- **Transactional order processing:** Database transactions maintain consistency during order and inventory operations.

## 📁 Project Structure

```text
CampusBite/
│
├── backend/
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── scripts/
│   │   ├── utils/
│   │   ├── app.js
│   │   └── server.js
│   ├── .env.example
│   └── package.json
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── pages/
│   │   └── services/
│   ├── .env.example
│   ├── index.html
│   └── package.json
│
├── README.md
└── .gitignore
```

## ⚙️ Installation and Setup

### 1. Clone the repository

```bash
git clone https://github.com/Aj-code-tech/CampusBite.git
cd CampusBite
```

### 2. Backend Setup

```bash
cd backend
npm install
```

Create a `.env` file using the example:

```bash
# Windows PowerShell
Copy-Item .env.example .env
```

Configure your PostgreSQL, JWT, Redis, and Razorpay credentials in the `.env` file.

### 3. Database Setup

- Create a PostgreSQL database named `campusbite`.
- Configure the database credentials in `backend/.env`.
- Run the database migrations:

```bash
npm run migrate
```

### 4. Start the Backend

```bash
npm run dev
```

Backend runs at:

`http://localhost:5000`

Health check:

`http://localhost:5000/health`

### 5. Frontend Setup

Open another terminal:

```bash
cd frontend
npm install
```

Create the frontend environment file:

```bash
# Windows PowerShell
Copy-Item .env.example .env
```

Start the frontend:

```bash
npm run dev
```

Frontend runs at:

`http://localhost:5173`

## 🔐 Environment Variables

### Backend

| Variable | Description |
|---|---|
| PORT | Backend server port |
| DB_USER | PostgreSQL username |
| DB_HOST | PostgreSQL host |
| DB_NAME | Database name |
| DB_PASSWORD | Database password |
| DB_PORT | PostgreSQL port |
| JWT_SECRET | JWT signing secret |
| JWT_EXPIRES_IN | JWT expiration duration |
| RAZORPAY_KEY_ID | Razorpay API key ID |
| RAZORPAY_KEY_SECRET | Razorpay API secret |
| RAZORPAY_WEBHOOK_SECRET | Optional webhook verification secret |
| LOW_STOCK_THRESHOLD | Low-stock alert threshold |
| REDIS_URL | Redis connection URL |

### Frontend

| Variable | Description |
|---|---|
| VITE_API_BASE_URL | Backend API base URL |

For local development, the frontend uses `/api/v1` through the Vite development proxy.

## 🔌 API Endpoints

Base URL: `/api/v1`

| Module | Method | Endpoint |
|---|---|---|
| Authentication | POST | `/auth/register` |
| Authentication | POST | `/auth/login` |
| Authentication | GET | `/auth/me` |
| Menu | GET | `/menu` |
| Menu | GET | `/menu/:id` |
| Menu | POST | `/menu` |
| Menu | PUT | `/menu/:id` |
| Menu | DELETE | `/menu/:id` |
| Cart | GET | `/cart` |
| Cart | POST | `/cart/items` |
| Cart | PUT | `/cart/items/:menuItemId` |
| Cart | DELETE | `/cart/items/:menuItemId` |
| Cart | DELETE | `/cart` |
| Orders | POST | `/orders` |
| Orders | GET | `/orders` |
| Orders | GET | `/orders/:orderId` |
| Orders | GET | `/orders/admin/all` |
| Orders | PATCH | `/orders/:orderId/status` |
| Inventory | GET | `/inventory` |
| Inventory | GET | `/inventory/:id` |
| Inventory | PUT | `/inventory/:id` |
| Payments | POST | `/payments/create` |
| Payments | POST | `/payments/verify` |
| Notifications | GET | `/notifications` |
| Notifications | PATCH | `/notifications/:notificationId/read` |
| Notifications | POST | `/notifications/read-all` |
| Analytics | POST | `/analytics/query` |
| Analytics | POST | `/analytics/trends` |
| Analytics | POST | `/analytics/charts` |
| Reservations | POST | `/reservations` |

Some endpoints require JWT authentication and admin authorization.

## 🔄 Real-Time Communication

CampusBite uses WebSockets for real-time communication.

WebSocket endpoint:

```text
/api/v1/ws
```

Authenticated users receive relevant order and notification updates without manually refreshing the application.

## 🧪 Testing

The following scenarios have been manually tested:

- Student and admin authentication.
- Menu browsing and inventory management.
- Cart operations and order creation.
- Concurrent checkout attempts with limited stock.
- Duplicate checkout requests using the same idempotency key.
- Inventory deduction after successful checkout.
- Admin order status transitions.
- Razorpay test-mode payment success.
- Real-time notifications and notification read operations.

## 🔒 Security

- Environment variables are excluded from Git.
- Password hashing using bcryptjs.
- JWT-based authentication.
- Role-based access control.
- Redis-backed API rate limiting.
- Razorpay payment signature verification.
- Transactional inventory updates.

**Never commit actual API keys, database passwords, JWT secrets, or Redis credentials.**

## 👨‍💻 Author

**CampusBite – Full Stack Development Project**

GitHub: [Aj-code-tech](https://github.com/Aj-code-tech)
