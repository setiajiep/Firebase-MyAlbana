export async function onRequestPost(context) {
    try {
        const { email, password } = await context.request.json();
        
        if (!email || !password) {
            return new Response(JSON.stringify({ message: "Email and password are required." }), {
                status: 400,
                headers: { "Content-Type": "application/json" }
            });
        }

        const db = context.env.DB;
        if (!db) {
            return new Response(JSON.stringify({ message: "Database binding missing. Please configure D1." }), {
                status: 500,
                headers: { "Content-Type": "application/json" }
            });
        }

        // Retrieve user
        const user = await db.prepare("SELECT * FROM users WHERE email = ?")
            .bind(email.toLowerCase())
            .first();

        if (!user) {
            return new Response(JSON.stringify({ message: "Invalid email or password." }), {
                status: 401,
                headers: { "Content-Type": "application/json" }
            });
        }

        // Perform Web Crypto SHA-256 hash
        const saltedInput = password + user.salt;
        const msgBuffer = new TextEncoder().encode(saltedInput);
        const hashBuffer = await crypto.subtle.digest("SHA-256", msgBuffer);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        const calculatedHash = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');

        if (calculatedHash !== user.password_hash) {
            return new Response(JSON.stringify({ message: "Invalid email or password." }), {
                status: 401,
                headers: { "Content-Type": "application/json" }
            });
        }

        // Create new session
        const sessionToken = crypto.randomUUID();
        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + 7); // Session valid for 7 days
        const expiresAtStr = expiresAt.toISOString();

        await db.prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)")
            .bind(sessionToken, user.id, expiresAtStr)
            .run();

        return new Response(JSON.stringify({
            message: "Login successful.",
            token: sessionToken
        }), {
            status: 200,
            headers: { "Content-Type": "application/json" }
        });

    } catch (err) {
        return new Response(JSON.stringify({ message: "Internal server error: " + err.message }), {
            status: 500,
            headers: { "Content-Type": "application/json" }
        });
    }
}

// Support OPTIONS for pre-flight check if CORS is ever needed
export async function onRequestOptions(context) {
    return new Response(null, {
        status: 204,
        headers: {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type, Authorization"
        }
    });
}
