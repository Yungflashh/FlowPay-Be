"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const helmet_1 = __importDefault(require("helmet"));
const morgan_1 = __importDefault(require("morgan"));
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
const database_1 = require("./config/database");
const logger_1 = require("./utils/logger");
const errorHandler_1 = require("./middleware/errorHandler");
const scheduler_1 = require("./jobs/scheduler");
const auth_1 = __importDefault(require("./routes/auth"));
const plans_1 = __importDefault(require("./routes/plans"));
const webhooks_1 = __importDefault(require("./routes/webhooks"));
const payments_1 = __importDefault(require("./routes/payments"));
const app = (0, express_1.default)();
const PORT = process.env.PORT || 5000;
// Security middleware
app.use((0, helmet_1.default)());
// CORS
app.use((0, cors_1.default)({
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-paystack-signature'],
}));
// Rate limiting
const limiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100,
    message: { success: false, message: 'Too many requests. Please try again later.' },
    standardHeaders: true,
    legacyHeaders: false,
});
const authLimiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: { success: false, message: 'Too many auth attempts. Please try again later.' },
});
app.use('/api/', limiter);
app.use('/api/auth/', authLimiter);
// Logging
app.use((0, morgan_1.default)('combined', { stream: { write: (msg) => logger_1.logger.info(msg.trim()) } }));
// Body parsing
app.use(express_1.default.json({ limit: '10mb' }));
app.use(express_1.default.urlencoded({ extended: true }));
// Health check
app.get('/health', (_req, res) => {
    res.json({
        success: true,
        message: 'FlowPay API is running',
        version: '1.0.0',
        timestamp: new Date().toISOString(),
        environment: process.env.NODE_ENV || 'development',
    });
});
// API Routes
app.use('/api/auth', auth_1.default);
app.use('/api/plans', plans_1.default);
app.use('/api/webhooks', webhooks_1.default);
app.use('/api/payments', payments_1.default);
// 404 handler
app.use(errorHandler_1.notFound);
// Global error handler
app.use(errorHandler_1.errorHandler);
// Start server
const startServer = async () => {
    await (0, database_1.connectDB)();
    app.listen(PORT, () => {
        logger_1.logger.info(`FlowPay API running on port ${PORT} in ${process.env.NODE_ENV || 'development'} mode`);
        logger_1.logger.info(`Health check: http://localhost:${PORT}/health`);
    });
    // Start background jobs
    (0, scheduler_1.startJobs)();
};
startServer();
exports.default = app;
//# sourceMappingURL=server.js.map