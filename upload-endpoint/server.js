require('dotenv').config();
const { assertEnv } = require('./config/env');
assertEnv();

const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const multer = require('multer');

const uploadRoutes = require('./routes/uploadRoutes');

const app = express();
const PORT = process.env.PORT || 5000;

// CORS allowlist — comma-separated origins via CORS_ORIGINS
const allowedOrigins = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

const corsOptions = {
    origin: (origin, callback) => {
        // Allow requests with no Origin (curl, server-to-server, mobile apps)
        if (!origin) return callback(null, true);
        if (allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }
        return callback(new Error('Not allowed by CORS'));
    },
    credentials: true
};

// Middleware
app.use(cors(corsOptions));
app.use(morgan('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Static /uploads dihapus — semua file sekarang ada di Cloudflare R2

// Routes
app.use('/api', uploadRoutes);

// Root endpoint
app.get('/', (req, res) => {
    res.send('Upload Endpoint Service (TAMAN BALURAN) is running...');
});

// Error handling middleware (untuk menangkap error dari multer)
app.use((err, req, res, next) => {
    if (err instanceof multer.MulterError) {
        return res.status(400).json({ status: 'error', message: err.message });
    } else if (err) {
        return res.status(400).json({ status: 'error', message: err.message });
    }
    next();
});

app.listen(PORT, () => {
    console.log(`Upload endpoint server running on http://localhost:${PORT}`);
});
