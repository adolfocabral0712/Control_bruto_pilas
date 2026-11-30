const API_PATH = "/api/liquidacion-fletes";

function corsHeaders(origin, allowedOrigins) {
  const headers = new Headers({
    "Cache-Control": "no-store",
    "Vary": "Origin",
  });

  if (origin && allowedOrigins.includes(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
  }

  return headers;
}

function jsonResponse(data, status, headers) {
  const responseHeaders = new Headers(headers);
  responseHeaders.set("Content-Type", "application/json; charset=utf-8");

  return new Response(JSON.stringify(data), {
    status,
    headers: responseHeaders,
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";

    const allowedOrigins = (env.ALLOWED_ORIGINS || "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean);

    const headers = corsHeaders(origin, allowedOrigins);

    if (url.pathname !== API_PATH) {
      return new Response("Not found", {
        status: 404,
        headers,
      });
    }

    if (origin && !allowedOrigins.includes(origin)) {
      return jsonResponse(
        { error: "Origen no autorizado." },
        403,
        headers,
      );
    }

    if (request.method === "OPTIONS") {
      headers.set("Access-Control-Allow-Methods", "GET, OPTIONS");
      headers.set("Access-Control-Allow-Headers", "Content-Type");
      headers.set("Access-Control-Max-Age", "86400");

      return new Response(null, {
        status: 204,
        headers,
      });
    }

    if (request.method !== "GET") {
      headers.set("Allow", "GET, OPTIONS");

      return jsonResponse(
        { error: "Método no permitido." },
        405,
        headers,
      );
    }

    if (!env.DROPBOX_JSON_URL) {
      return jsonResponse(
        {
          error:
            "Falta configurar el Secret DROPBOX_JSON_URL en Cloudflare.",
        },
        500,
        headers,
      );
    }

    try {
      const upstream = await fetch(env.DROPBOX_JSON_URL, {
        headers: {
          Accept: "application/json",
        },
        cache: "no-store",
      });

      if (!upstream.ok) {
        return jsonResponse(
          {
            error: `Dropbox respondió con estado ${upstream.status}.`,
          },
          502,
          headers,
        );
      }

      const body = await upstream.text();
      let data;

      try {
        data = JSON.parse(body);
      } catch {
        return jsonResponse(
          { error: "La respuesta de Dropbox no es un JSON válido." },
          502,
          headers,
        );
      }

      if (!data || !Array.isArray(data.fletes)) {
        return jsonResponse(
          {
            error:
              'El JSON no contiene la lista esperada "fletes".',
          },
          502,
          headers,
        );
      }

      const responseHeaders = new Headers(headers);
      responseHeaders.set(
        "Content-Type",
        "application/json; charset=utf-8",
      );

      return new Response(body, {
        status: 200,
        headers: responseHeaders,
      });
    } catch {
      return jsonResponse(
        {
          error: "No se pudo consultar el archivo de datos de Dropbox.",
        },
        502,
        headers,
      );
    }
  },
};
