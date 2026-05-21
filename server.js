import makeWASocket, { DisconnectReason, useMultiFileAuthState, fetchLatestBaileysVersion } from '@whiskeysockets/baileys';
import { Boom } from '@hapi/boom';
import path from 'path';
import fs from 'fs';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import qrcode from 'qrcode';
import pino from 'pino';
import crypto from 'crypto';

// Load environment variables
dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public', {
    maxAge: '1y',
    setHeaders: (res, filePath) => {
        if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
        } else {
            res.setHeader('Cache-Control', 'public, max-age=31536000');
        }
    }
}));

const PORT = process.env.PORT || 3000;
const DEVICES_FILE = path.resolve('devices.json');

// Active WhatsApp Sessions in-memory store
// Format: { [deviceId]: { sock, status, qr, phoneNumber, pushName, totalMessagesSent } }
const activeSessions = {};
let activeClients = []; // SSE clients

// Helper functions for devices.json database
function loadDevices() {
    if (!fs.existsSync(DEVICES_FILE)) {
        return [];
    }
    try {
        return JSON.parse(fs.readFileSync(DEVICES_FILE, 'utf8'));
    } catch (err) {
        console.error("Error reading devices file:", err.message);
        return [];
    }
}

function saveDevices(devices) {
    try {
        fs.writeFileSync(DEVICES_FILE, JSON.stringify(devices, null, 2), 'utf8');
    } catch (err) {
        console.error("Error writing devices file:", err.message);
    }
}

const PHONEBOOK_FILE = path.resolve('phonebook.json');

function loadPhonebook() {
    if (!fs.existsSync(PHONEBOOK_FILE)) {
        return { groups: [], contacts: [] };
    }
    try {
        return JSON.parse(fs.readFileSync(PHONEBOOK_FILE, 'utf8'));
    } catch (err) {
        console.error("Error reading phonebook file:", err.message);
        return { groups: [], contacts: [] };
    }
}

function savePhonebook(data) {
    try {
        fs.writeFileSync(PHONEBOOK_FILE, JSON.stringify(data, null, 2), 'utf8');
    } catch (err) {
        console.error("Error writing phonebook file:", err.message);
    }
}

// Migrate legacy single-session configuration if devices.json doesn't exist
function migrateLegacyDevice() {
    if (!fs.existsSync(path.resolve('sessions'))) {
        fs.mkdirSync(path.resolve('sessions'), { recursive: true });
    }
    
    const devices = loadDevices();
    if (devices.length === 0) {
        let apiToken = process.env.API_KEY;
        if (!apiToken || apiToken === 'wa_api_local_secret_key_12345') {
            apiToken = 'wa_' + crypto.randomBytes(16).toString('hex');
            console.log(`[Security] Generated new secure random API key for migrated device.`);
        }
        const webhook = process.env.WEBHOOK_URL || '';
        const legacyAuthExists = fs.existsSync(path.resolve('auth_info_baileys'));
        
        if (apiToken || legacyAuthExists) {
            console.log("Migrating legacy single-session device to multi-device database...");
            const legacyDevice = {
                id: 'device_legacy',
                name: 'Default Device',
                apiKey: apiToken,
                webhookUrl: webhook,
                authPath: legacyAuthExists ? 'auth_info_baileys' : 'sessions/auth_info_device_legacy',
                createdAt: new Date().toISOString()
            };
            
            // If folder doesn't exist but we use fallback path, make sure parent exists
            devices.push(legacyDevice);
            saveDevices(devices);
        }
    }
}

// Real-time SSE State Broadcast for a device
function broadcastDeviceState(deviceId) {
    const session = activeSessions[deviceId] || {};
    const devices = loadDevices();
    const devInfo = devices.find(d => d.id === deviceId) || {};
    
    const payload = JSON.stringify({
        deviceId: deviceId,
        name: devInfo.name || 'WhatsApp Session',
        apiKey: devInfo.apiKey || '',
        webhookUrl: devInfo.webhookUrl || '',
        status: session.status || 'DISCONNECTED',
        qr: session.qr || null,
        phoneNumber: session.phoneNumber || null,
        pushName: session.pushName || null,
        totalMessagesSent: session.totalMessagesSent || 0
    });
    
    activeClients.forEach(client => {
        try {
            client.write(`data: ${payload}\n\n`);
        } catch (err) {
            console.error('Error writing to client:', err.message);
        }
    });
}

// Format Phone Number helper
function formatPhoneNumber(number) {
    let cleaned = number.replace(/[^0-9]/g, '');
    if (cleaned.startsWith('0')) {
        cleaned = '62' + cleaned.slice(1);
    }
    if (!cleaned.includes('@s.whatsapp.net')) {
        cleaned = `${cleaned}@s.whatsapp.net`;
    }
    return cleaned;
}

// Initialize WhatsApp connection for a specific device
async function initializeDevice(device) {
    const deviceId = device.id;
    console.log(`Initializing WhatsApp Connection for Device: ${device.name} (${deviceId})...`);
    
    if (!activeSessions[deviceId]) {
        activeSessions[deviceId] = {
            sock: null,
            status: 'CONNECTING',
            qr: null,
            phoneNumber: null,
            pushName: null,
            totalMessagesSent: 0
        };
    } else {
        activeSessions[deviceId].status = 'CONNECTING';
        activeSessions[deviceId].qr = null;
    }
    
    broadcastDeviceState(deviceId);
    
    try {
        const { state, saveCreds } = await useMultiFileAuthState(device.authPath);
        
        let version = [2, 3000, 1017641644];
        try {
            const latest = await fetchLatestBaileysVersion();
            if (latest && latest.version) {
                version = latest.version;
                console.log(`[${device.name}] Latest WhatsApp Web version: ${version.join('.')}`);
            }
        } catch (e) {
            console.warn(`[${device.name}] Failed to fetch latest Baileys version, using fallback:`, e.message);
        }
        
        const sock = makeWASocket({
            auth: state,
            version: version,
            browser: ['Windows', 'Chrome', '110.0.5481.177'],
            logger: pino({ level: 'silent' })
        });
        
        activeSessions[deviceId].sock = sock;
        
        sock.ev.on('creds.update', saveCreds);
        
        sock.ev.on('connection.update', async (update) => {
            const { connection, lastDisconnect, qr } = update;
            
            if (qr) {
                console.log(`[${device.name}] New QR code received.`);
                activeSessions[deviceId].status = 'QR_CODE';
                try {
                    activeSessions[deviceId].qr = await qrcode.toDataURL(qr);
                } catch (err) {
                    console.error(`[${device.name}] Failed to generate QR base64:`, err.message);
                }
                broadcastDeviceState(deviceId);
            }
            
            if (connection === 'close') {
                const lastDisconnectError = lastDisconnect?.error;
                const statusCode = (lastDisconnectError instanceof Boom) ? lastDisconnectError.output?.statusCode : null;
                
                console.log(`[${device.name}] Connection closed. Reason: ${lastDisconnectError?.message || lastDisconnectError}. Status: ${statusCode}`);
                
                if (statusCode !== DisconnectReason.loggedOut) {
                    console.log(`[${device.name}] Reconnecting in 5 seconds...`);
                    activeSessions[deviceId].status = 'CONNECTING';
                    activeSessions[deviceId].qr = null;
                    broadcastDeviceState(deviceId);
                    
                    const currentDevices = loadDevices();
                    if (currentDevices.some(d => d.id === deviceId)) {
                        setTimeout(() => initializeDevice(device), 5000);
                    }
                } else {
                    console.log(`[${device.name}] Logged out. Clearing session files...`);
                    activeSessions[deviceId].status = 'DISCONNECTED';
                    activeSessions[deviceId].qr = null;
                    activeSessions[deviceId].phoneNumber = null;
                    activeSessions[deviceId].pushName = null;
                    broadcastDeviceState(deviceId);
                    
                    try {
                        fs.rmSync(device.authPath, { recursive: true, force: true });
                    } catch (e) {
                        console.error(`[${device.name}] Failed to clear auth directory:`, e.message);
                    }
                    
                    const currentDevices = loadDevices();
                    if (currentDevices.some(d => d.id === deviceId)) {
                        setTimeout(() => initializeDevice(device), 2000);
                    }
                }
            } else if (connection === 'open') {
                console.log(`[${device.name}] WhatsApp connection opened!`);
                activeSessions[deviceId].status = 'CONNECTED';
                activeSessions[deviceId].qr = null;
                activeSessions[deviceId].phoneNumber = sock.user.id.split(':')[0] || sock.user.id.split('@')[0];
                activeSessions[deviceId].pushName = sock.user.name || null;
                broadcastDeviceState(deviceId);
            }
        });
        
        sock.ev.on('messages.upsert', async ({ messages, type }) => {
            if (type !== 'notify') return;
            
            for (const msg of messages) {
                if (msg.key.fromMe) continue;
                
                const remoteJid = msg.key.remoteJid;
                if (!remoteJid.endsWith('@s.whatsapp.net')) continue;
                
                const textMessage = msg.message?.conversation || msg.message?.extendedTextMessage?.text;
                console.log(`[${device.name}] Incoming message from [${msg.pushName || remoteJid.split('@')[0]}]: ${textMessage || '[Non-text message]'}`);
                
                const currentDevices = loadDevices();
                const currentDev = currentDevices.find(d => d.id === deviceId);
                const webhookUrl = currentDev?.webhookUrl;
                
                if (webhookUrl) {
                    try {
                        const payload = {
                            deviceId: deviceId,
                            deviceName: device.name,
                            event: 'message.received',
                            id: msg.key.id,
                            from: remoteJid.split('@')[0],
                            pushName: msg.pushName || null,
                            timestamp: msg.messageTimestamp,
                            message: {
                                text: textMessage || null,
                                type: Object.keys(msg.message || {})[0] || 'unknown',
                                raw: msg.message
                            }
                        };
                        
                        fetch(webhookUrl, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(payload)
                        }).then(response => {
                            if (response.ok) {
                                console.log(`[${device.name}] Successfully sent webhook to ${webhookUrl}`);
                            } else {
                                console.warn(`[${device.name}] Webhook returned status ${response.status}`);
                            }
                        }).catch(err => {
                            console.error(`[${device.name}] Webhook error calling ${webhookUrl}:`, err.message);
                        });
                        
                    } catch (err) {
                        console.error(`[${device.name}] Failed to dispatch webhook:`, err.message);
                    }
                }
            }
        });
        
    } catch (err) {
        console.error(`[${device.name}] Fatal error in client initialization:`, err.message);
        activeSessions[deviceId].status = 'DISCONNECTED';
        broadcastDeviceState(deviceId);
    }
}

// Authentication Middleware for Management API endpoints
function managementAuthMiddleware(req, res, next) {
    const devices = loadDevices();
    const devicesWithKeys = devices.filter(d => d.apiKey);
    
    // If no devices exist or no devices have keys, allow public access
    if (devicesWithKeys.length === 0) {
        return next();
    }
    
    let token = req.headers['authorization'] || req.body.token || req.query.token;
    if (!token) {
        return res.status(401).json({ error: "Unauthorized: Missing API Key" });
    }
    
    if (token.startsWith('Bearer ')) {
        token = token.substring(7).trim();
    }
    
    const isMatched = devices.some(d => d.apiKey === token);
    if (!isMatched) {
        return res.status(401).json({ error: "Unauthorized: Invalid API Key" });
    }
    
    next();
}

// Helper to authenticate outgoing message senders and map to active WhatsApp session
function getDeviceSession(req, res) {
    let token = req.headers['authorization'] || req.body.token || req.query.token;
    const devices = loadDevices();
    
    if (!token) {
        // Fallback: If only 1 device exists and has empty token, auto-route to it
        if (devices.length === 1 && !devices[0].apiKey) {
            const dev = devices[0];
            const session = activeSessions[dev.id];
            if (!session || session.status !== 'CONNECTED' || !session.sock) {
                res.status(503).json({ status: false, reason: `Device [${dev.name}] is not connected. Status: ${session?.status || 'DISCONNECTED'}` });
                return null;
            }
            return { device: dev, session };
        }
        
        res.status(401).json({ status: false, reason: "Unauthorized: Missing API Key in Authorization header, body token, or query param." });
        return null;
    }
    
    if (token.startsWith('Bearer ')) {
        token = token.substring(7).trim();
    }
    
    const device = devices.find(d => d.apiKey === token);
    if (!device) {
        res.status(401).json({ status: false, reason: "Unauthorized: Invalid API Key." });
        return null;
    }
    
    const session = activeSessions[device.id];
    if (!session || session.status !== 'CONNECTED' || !session.sock) {
        res.status(503).json({ status: false, reason: `Device [${device.name}] is not connected. Status: ${session?.status || 'DISCONNECTED'}` });
        return null;
    }
    
    return { device, session };
}

// Helper to read Cloudflare Tunnel Public Url
function getCloudflareUrl() {
    try {
        const logPath = path.resolve('cloudflared.log');
        if (fs.existsSync(logPath)) {
            const logContent = fs.readFileSync(logPath, 'utf8');
            const matches = logContent.match(/https:\/\/[a-zA-Z0-9-]+\.trycloudflare\.com/g);
            if (matches && matches.length > 0) {
                return matches[matches.length - 1];
            }
        }
    } catch (err) {
        console.error("Failed to read cloudflared log:", err.message);
    }
    return null;
}

// ----------------------------------------------------
// REST API ROUTES
// ----------------------------------------------------

// SSE Events Stream Endpoint
app.get('/api/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    
    // Push initial status for all devices
    const devices = loadDevices();
    devices.forEach(device => {
        const session = activeSessions[device.id] || {};
        const payload = JSON.stringify({
            deviceId: device.id,
            name: device.name,
            apiKey: device.apiKey,
            webhookUrl: device.webhookUrl,
            status: session.status || 'DISCONNECTED',
            qr: session.qr || null,
            phoneNumber: session.phoneNumber || null,
            pushName: session.pushName || null,
            totalMessagesSent: session.totalMessagesSent || 0
        });
        res.write(`data: ${payload}\n\n`);
    });
    
    activeClients.push(res);
    
    req.on('close', () => {
        activeClients = activeClients.filter(client => client !== res);
    });
});

// GET All Devices Status
app.get('/api/status', (req, res) => {
    const devices = loadDevices();
    const publicUrl = process.env.PUBLIC_URL || getCloudflareUrl();
    
    const results = devices.map(device => {
        const session = activeSessions[device.id] || {};
        return {
            id: device.id,
            name: device.name,
            apiKey: device.apiKey,
            webhookUrl: device.webhookUrl,
            status: session.status || 'DISCONNECTED',
            authenticated: session.status === 'CONNECTED',
            hasQr: !!session.qr,
            qr: session.qr || null,
            phoneNumber: session.phoneNumber || null,
            pushName: session.pushName || null,
            totalMessagesSent: session.totalMessagesSent || 0
        };
    });
    
    res.json({
        devices: results,
        publicUrl: publicUrl
    });
});

// POST Create New WhatsApp Device
app.post('/api/devices', managementAuthMiddleware, (req, res) => {
    const { name } = req.body;
    if (!name) {
        return res.status(400).json({ error: "Device name is required" });
    }
    
    const devices = loadDevices();
    const newId = `device_${Date.now()}`;
    const newApiKey = 'wa_' + crypto.randomBytes(16).toString('hex');
    
    const newDevice = {
        id: newId,
        name: name,
        apiKey: newApiKey,
        webhookUrl: '',
        authPath: `sessions/auth_info_${newId}`,
        createdAt: new Date().toISOString()
    };
    
    devices.push(newDevice);
    saveDevices(devices);
    
    // Spin up WhatsApp Baileys socket for the new device
    initializeDevice(newDevice);
    
    res.json({
        success: true,
        message: "Device added successfully",
        device: {
            id: newDevice.id,
            name: newDevice.name,
            apiKey: newDevice.apiKey,
            webhookUrl: newDevice.webhookUrl
        }
    });
});

// POST Update Device Webhook / ApiKey / Name
app.post('/api/config', managementAuthMiddleware, (req, res) => {
    const { deviceId, webhookUrl, apiKey, name } = req.body;
    if (!deviceId) {
        return res.status(400).json({ error: "Device ID is required" });
    }
    
    const devices = loadDevices();
    const idx = devices.findIndex(d => d.id === deviceId);
    if (idx === -1) {
        return res.status(404).json({ error: "Device not found" });
    }
    
    if (webhookUrl !== undefined) {
        devices[idx].webhookUrl = webhookUrl;
    }
    if (apiKey !== undefined) {
        devices[idx].apiKey = apiKey;
    }
    if (name !== undefined) {
        devices[idx].name = name;
    }
    
    saveDevices(devices);
    broadcastDeviceState(deviceId);
    
    res.json({ success: true, message: "Configuration updated successfully" });
});

// POST Logout Device
app.post('/api/logout', managementAuthMiddleware, async (req, res) => {
    const { deviceId } = req.body;
    if (!deviceId) {
        return res.status(400).json({ error: "Device ID is required" });
    }
    
    const devices = loadDevices();
    const device = devices.find(d => d.id === deviceId);
    if (!device) {
        return res.status(404).json({ error: "Device not found" });
    }
    
    console.log(`Logout requested for device ${device.name} (${deviceId})...`);
    
    const session = activeSessions[deviceId];
    if (session && session.sock) {
        try {
            await session.sock.logout();
        } catch (e) {
            console.log(`[${device.name}] Socket logout failed:`, e.message);
        }
        try {
            session.sock.end();
        } catch (e) {
            console.log(`[${device.name}] Socket close failed:`, e.message);
        }
    }
    
    const authPath = path.resolve(device.authPath);
    if (fs.existsSync(authPath)) {
        try {
            fs.rmSync(authPath, { recursive: true, force: true });
        } catch (e) {
            console.error(`[${device.name}] Failed to delete auth path:`, e.message);
        }
    }
    
    if (activeSessions[deviceId]) {
        activeSessions[deviceId].status = 'DISCONNECTED';
        activeSessions[deviceId].qr = null;
        activeSessions[deviceId].phoneNumber = null;
        activeSessions[deviceId].pushName = null;
    }
    
    broadcastDeviceState(deviceId);
    
    setTimeout(() => initializeDevice(device), 1500);
    
    res.json({ success: true, message: "Device session logged out and cleared" });
});

// POST Delete Device
app.post('/api/devices/delete', managementAuthMiddleware, async (req, res) => {
    const { deviceId } = req.body;
    if (!deviceId) {
        return res.status(400).json({ error: "Device ID is required" });
    }
    
    const devices = loadDevices();
    const idx = devices.findIndex(d => d.id === deviceId);
    if (idx === -1) {
        return res.status(404).json({ error: "Device not found" });
    }
    
    const device = devices[idx];
    console.log(`Deleting device ${device.name} (${deviceId})...`);
    
    const session = activeSessions[deviceId];
    if (session && session.sock) {
        try {
            session.sock.end();
        } catch (e) {
            console.log(`[${device.name}] Socket end error:`, e.message);
        }
    }
    
    const authPath = path.resolve(device.authPath);
    if (fs.existsSync(authPath)) {
        try {
            fs.rmSync(authPath, { recursive: true, force: true });
        } catch (e) {
            console.error(`[${device.name}] Failed to clear auth directory:`, e.message);
        }
    }
    
    devices.splice(idx, 1);
    saveDevices(devices);
    
    delete activeSessions[deviceId];
    
    activeClients.forEach(client => {
        try {
            client.write(`data: ${JSON.stringify({ deviceId, deleted: true })}\n\n`);
        } catch (err) {
            console.error('Error writing delete event:', err.message);
        }
    });
    
    res.json({ success: true, message: `Device ${device.name} deleted successfully` });
});

// POST Fonnte compatibility send
app.post('/send', async (req, res) => {
    const target = req.body.target || req.body.to;
    const message = req.body.message;
    
    if (!target || !message) {
        return res.status(400).json({ status: false, reason: "Missing required fields: 'target' and 'message'" });
    }
    
    const connection = getDeviceSession(req, res);
    if (!connection) return;
    
    const { device, session } = connection;
    
    try {
        const formattedJid = formatPhoneNumber(target);
        await session.sock.sendMessage(formattedJid, { text: message });
        session.totalMessagesSent++;
        broadcastDeviceState(device.id);
        
        res.json({
            status: true,
            reason: "Message sent successfully"
        });
    } catch (err) {
        console.error(`[${device.name}] Outgoing send error:`, err);
        res.status(500).json({ status: false, reason: "Failed to send message: " + err.message });
    }
});

// POST send message
app.post('/api/send-message', async (req, res) => {
    const { to, message } = req.body;
    
    if (!to || !message) {
        return res.status(400).json({ error: "Missing required fields: 'to' and 'message'" });
    }
    
    const connection = getDeviceSession(req, res);
    if (!connection) return;
    
    const { device, session } = connection;
    
    try {
        const formattedJid = formatPhoneNumber(to);
        const result = await session.sock.sendMessage(formattedJid, { text: message });
        session.totalMessagesSent++;
        broadcastDeviceState(device.id);
        
        res.json({
            success: true,
            message: "Message dispatched successfully",
            id: result.key.id,
            to: formattedJid.split('@')[0],
            timestamp: result.messageTimestamp
        });
    } catch (err) {
        console.error(`[${device.name}] Send message error:`, err);
        res.status(500).json({ error: "Failed to send message: " + err.message });
    }
});

// POST send media
app.post('/api/send-media', async (req, res) => {
    const { to, url, caption, type } = req.body;
    
    if (!to || !url) {
        return res.status(400).json({ error: "Missing required fields: 'to' and 'url'" });
    }
    
    const connection = getDeviceSession(req, res);
    if (!connection) return;
    
    const { device, session } = connection;
    const mediaType = type || 'image';
    
    try {
        const formattedJid = formatPhoneNumber(to);
        let mediaPayload = {};
        
        if (mediaType === 'image') {
            mediaPayload = { image: { url }, caption };
        } else if (mediaType === 'video') {
            mediaPayload = { video: { url }, caption };
        } else if (mediaType === 'document') {
            const filename = url.split('/').pop() || 'document';
            mediaPayload = { document: { url }, caption, fileName: filename };
        } else {
            return res.status(400).json({ error: "Unsupported media type. Use: 'image', 'video', 'document'" });
        }
        
        const result = await session.sock.sendMessage(formattedJid, mediaPayload);
        session.totalMessagesSent++;
        broadcastDeviceState(device.id);
        
        res.json({
            success: true,
            message: `${mediaType} message dispatched successfully`,
            id: result.key.id,
            to: formattedJid.split('@')[0],
            timestamp: result.messageTimestamp
        });
    } catch (err) {
        console.error(`[${device.name}] Send media error:`, err);
        res.status(500).json({ error: "Failed to send media message: " + err.message });
    }
});

// --- PHONEBOOK REST API ---

// GET Whole Phonebook Data
app.get('/api/phonebook', (req, res) => {
    const data = loadPhonebook();
    res.json(data);
});

// POST Create or Update Contact Group
app.post('/api/phonebook/groups', (req, res) => {
    const { id, name } = req.body;
    if (!name) {
        return res.status(400).json({ error: "Group name is required" });
    }
    
    const data = loadPhonebook();
    let group;
    
    if (id) {
        // Update existing group
        const idx = data.groups.findIndex(g => g.id === id);
        if (idx === -1) {
            return res.status(404).json({ error: "Group not found" });
        }
        data.groups[idx].name = name;
        group = data.groups[idx];
    } else {
        // Create new group
        group = {
            id: `g_${Date.now()}`,
            name
        };
        data.groups.push(group);
    }
    
    savePhonebook(data);
    res.json({ success: true, group });
});

// DELETE Contact Group
app.delete('/api/phonebook/groups/:id', (req, res) => {
    const { id } = req.params;
    const data = loadPhonebook();
    
    const idx = data.groups.findIndex(g => g.id === id);
    if (idx === -1) {
        return res.status(404).json({ error: "Group not found" });
    }
    
    data.groups.splice(idx, 1);
    
    // Also release/unbind contacts associated with this group (set groupId to empty)
    data.contacts = data.contacts.map(c => {
        if (c.groupId === id) {
            return { ...c, groupId: "" };
        }
        return c;
    });
    
    savePhonebook(data);
    res.json({ success: true, message: "Group deleted successfully" });
});

// POST Create or Update Contact
app.post('/api/phonebook/contacts', (req, res) => {
    const { id, name, number, groupId } = req.body;
    if (!name || !number) {
        return res.status(400).json({ error: "Name and number are required" });
    }
    
    const data = loadPhonebook();
    let contact;
    
    if (id) {
        // Update existing contact
        const idx = data.contacts.findIndex(c => c.id === id);
        if (idx === -1) {
            return res.status(404).json({ error: "Contact not found" });
        }
        data.contacts[idx] = {
            ...data.contacts[idx],
            name,
            number,
            groupId: groupId || ""
        };
        contact = data.contacts[idx];
    } else {
        // Create new contact
        contact = {
            id: `c_${Date.now()}`,
            name,
            number,
            groupId: groupId || ""
        };
        data.contacts.push(contact);
    }
    
    savePhonebook(data);
    res.json({ success: true, contact });
});

// DELETE Contact
app.delete('/api/phonebook/contacts/:id', (req, res) => {
    const { id } = req.params;
    const data = loadPhonebook();
    
    const idx = data.contacts.findIndex(c => c.id === id);
    if (idx === -1) {
        return res.status(404).json({ error: "Contact not found" });
    }
    
    data.contacts.splice(idx, 1);
    savePhonebook(data);
    res.json({ success: true, message: "Contact deleted successfully" });
});

// GET active WhatsApp Device groups
app.get('/api/devices/:deviceId/wa-groups', async (req, res) => {
    const { deviceId } = req.params;
    const session = activeSessions[deviceId];
    if (!session || session.status !== 'CONNECTED' || !session.sock) {
        return res.status(503).json({ error: "Device is not connected or session not active" });
    }
    
    try {
        const groupsObj = await session.sock.groupFetchAllParticipating();
        const groupsList = Object.values(groupsObj).map(group => ({
            id: group.id,
            name: group.subject
        }));
        res.json({ success: true, groups: groupsList });
    } catch (err) {
        console.error("Failed to fetch WhatsApp groups for device " + deviceId + ":", err);
        res.status(500).json({ error: "Failed to fetch WhatsApp groups: " + err.message });
    }
});

// Start web server and initialize WhatsApp clients
app.listen(PORT, () => {
    console.log(`==================================================`);
    console.log(`   WhatsApp Local API running on port ${PORT}      `);
    console.log(`   Dashboard: http://localhost:${PORT}             `);
    console.log(`==================================================`);
    
    migrateLegacyDevice();
    
    // Security check: Automatically regenerate insecure or empty tokens
    const devices = loadDevices();
    let devicesUpdated = false;
    const cleanedDevices = devices.map(device => {
        if (!device.apiKey || device.apiKey === 'wa_api_local_secret_key_12345') {
            device.apiKey = 'wa_' + crypto.randomBytes(16).toString('hex');
            devicesUpdated = true;
            console.log(`[Security] Automatically generated secure random API token for device: ${device.name}`);
        }
        return device;
    });
    
    if (devicesUpdated) {
        saveDevices(cleanedDevices);
    }
    
    const finalDevices = loadDevices();
    if (finalDevices.length === 0) {
        console.log("No devices found. Click 'Add Device' from the dashboard to get started!");
    } else {
        finalDevices.forEach(device => {
            initializeDevice(device);
        });
    }
});
