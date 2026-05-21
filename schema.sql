-- D1 Database Schema for WaApi Dashboard SaaS
DROP TABLE IF EXISTS sessions;
DROP TABLE IF EXISTS users;

CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    api_host TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    expires_at DATETIME NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Seed initial user
INSERT INTO users (email, password_hash, salt, api_host) 
VALUES (
    'setiajiekaputra00@gmail.com', 
    '8c568eade8924fe72792f5466c9890d0a8da952d103628621bdebd5f9814e81a', 
    'waapi_salt_12345', 
    'https://waapi.hsblink.web.id'
);
