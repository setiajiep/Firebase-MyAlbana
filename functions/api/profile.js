async function getAuthenticatedUser(request, db) {
    const authHeader = request.headers.get("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return null;
    }
    const token = authHeader.substring(7);

    const now = new Date().toISOString();
    // Query session and join user
    const sessionUser = await db.prepare(
        `SELECT s.token, s.expires_at, u.id, u.email, u.api_host 
         FROM sessions s 
         JOIN users u ON s.user_id = u.id 
         WHERE s.token = ? AND s.expires_at > ?`
    ).bind(token, now).first();

    return sessionUser || null;
}

export async function onRequestGet(context) {
    try {
        const db = context.env.DB;
        if (!db) {
            return new Response(JSON.stringify({ message: "Database binding missing." }), {
                status: 500,
                headers: { "Content-Type": "application/json" }
            });
        }

        const user = await getAuthenticatedUser(context.request, db);
        if (!user) {
            return new Response(JSON.stringify({ message: "Unauthorized. Session expired or invalid." }), {
                status: 401,
                headers: { "Content-Type": "application/json" }
            });
        }

        return new Response(JSON.stringify({
            email: user.email,
            api_host: user.api_host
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

export async function onRequestPost(context) {
    try {
        const db = context.env.DB;
        if (!db) {
            return new Response(JSON.stringify({ message: "Database binding missing." }), {
                status: 500,
                headers: { "Content-Type": "application/json" }
            });
        }

        const user = await getAuthenticatedUser(context.request, db);
        if (!user) {
            return new Response(JSON.stringify({ message: "Unauthorized." }), {
                status: 401,
                headers: { "Content-Type": "application/json" }
            });
        }

        const { api_host } = await context.request.json();
        if (!api_host) {
            return new Response(JSON.stringify({ message: "api_host is required." }), {
                status: 400,
                headers: { "Content-Type": "application/json" }
            });
        }

        // Update database
        await db.prepare("UPDATE users SET api_host = ? WHERE id = ?")
            .bind(api_host, user.id)
            .run();

        return new Response(JSON.stringify({
            message: "Profile updated successfully.",
            api_host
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
